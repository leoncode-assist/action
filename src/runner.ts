import * as core from "@actions/core";
import * as github from "@actions/github";
import { createBudget, fullContextCandidates, smartContextCandidates } from "./context";
import { getActionConfig } from "./config";
import { parseChangedLines } from "./diff";
import { getFileText, getTreeEntries, listChangedFiles, listPreviousReviews, submitReview } from "./github-api";
import { callModelWithFallbacks, normalizeEndpoint, parseJson } from "./model";
import {
  buildInlineComments,
  buildReviewBody,
  buildReviewInput,
  chooseReviewEvent,
  normalizeReview,
  validateFindings,
} from "./review";
import type { ChangedFileContent, ChangedFileSummary, ContextFile, ContextStats, RepositoryRef, ReviewEvent, SkippedFile } from "./types";
import { byteLength, byteSlice, isExcluded, isProbablyTextPath, redactUrl, slugForMarker } from "./utils";

export async function run(): Promise<void> {
  const config = getActionConfig();
  const octokit = github.getOctokit(config.githubToken);
  const owner = github.context.repo.owner;
  const repo = github.context.repo.repo;
  const pr = github.context.payload.pull_request;

  const outputAndReturn = (findingCount: number, reviewEvent: ReviewEvent, message?: string) => {
    core.setOutput("finding_count", String(findingCount));
    core.setOutput("review_event", reviewEvent);
    if (message) core.info(message);
  };

  if (!pr) {
    outputAndReturn(0, "SKIPPED", "No pull_request payload found. This action must run from a pull_request or pull_request_target workflow.");
    return;
  }

  const modelKey = slugForMarker(config.model);
  const marker = `<!-- leoncode-assist:${pr.head.sha}:${modelKey} -->`;
  const previousReviews = await listPreviousReviews(octokit, owner, repo, pr.number);
  if (previousReviews.some((review) => String(review.body || "").includes(marker))) {
    outputAndReturn(0, "SKIPPED", `Review already exists for ${config.model} at ${pr.head.sha}.`);
    return;
  }

  const allChangedFiles = await listChangedFiles(octokit, owner, repo, pr.number);
  const skippedFiles: SkippedFile[] = [];
  const filteredFiles = allChangedFiles.filter((file) => {
    if (isExcluded(file.filename, config.excludePatterns)) {
      skippedFiles.push({ path: file.filename, reason: "excluded" });
      return false;
    }
    if (!isProbablyTextPath(file.filename)) {
      skippedFiles.push({ path: file.filename, reason: "non-text extension" });
      return false;
    }
    return true;
  });
  const reviewableFiles = filteredFiles.slice(0, config.maxFiles);
  if (filteredFiles.length > reviewableFiles.length) {
    skippedFiles.push({ path: `${filteredFiles.length - reviewableFiles.length} additional changed file(s)`, reason: "max_files limit" });
  }

  const changedLineMap = new Map<string, Set<number>>();
  const changedFileSummaries: ChangedFileSummary[] = [];
  let usedPatchBytes = 0;
  for (const file of reviewableFiles) {
    const changedLines = parseChangedLines(file.patch || "");
    changedLineMap.set(file.filename, changedLines);
    const patch = file.patch || "";
    let includedPatch = patch;
    if (usedPatchBytes + byteLength(includedPatch) > config.maxPatchBytes) {
      const remaining = Math.max(config.maxPatchBytes - usedPatchBytes, 0);
      includedPatch = byteSlice(includedPatch, remaining);
      if (includedPatch) includedPatch += "\n[patch truncated by max_patch_bytes]";
    }
    usedPatchBytes += byteLength(includedPatch);
    changedFileSummaries.push({
      path: file.filename,
      previous_path: file.previous_filename || null,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      changes: file.changes,
      changed_lines: Array.from(changedLines).sort((a, b) => a - b),
      patch: includedPatch,
    });
  }

  const headRepo: RepositoryRef = pr.head.repo ? { owner: pr.head.repo.owner.login, repo: pr.head.repo.name } : { owner, repo };
  const baseRepo: RepositoryRef = pr.base.repo ? { owner: pr.base.repo.owner.login, repo: pr.base.repo.name } : { owner, repo };
  const headRef = pr.head.sha;
  const baseRef = pr.base.sha;
  const contextStats: ContextStats = {
    changed_files: reviewableFiles.length,
    skipped_files: skippedFiles.length,
    context_files: 0,
    context_bytes: 0,
    context_mode: config.contextMode,
  };

  const tree = config.contextMode === "diff" ? [] : await getTreeEntries(octokit, headRepo, headRef, core.warning);
  const knownPaths = new Set(tree.map((entry) => entry.path));
  for (const file of reviewableFiles) knownPaths.add(file.filename);

  const changedFileContents: ChangedFileContent[] = [];
  const contextBudget = createBudget(config.maxContextFiles, config.maxContextBytes);
  if (config.contextMode !== "diff") {
    for (const file of reviewableFiles) {
      const headPath = file.filename;
      const basePath = file.previous_filename || file.filename;
      const headContent = file.status === "removed" ? null : await getFileText(octokit, headRepo, headRef, headPath, core.warning);
      const baseContent = file.status === "added" ? null : await getFileText(octokit, baseRepo, baseRef, basePath, core.warning);
      changedFileContents.push({
        path: headPath,
        previous_path: file.previous_filename || null,
        status: file.status,
        head_content: contextBudget.takeText(headContent, `changed:${headPath}:head`),
        base_content: contextBudget.takeText(baseContent, `changed:${headPath}:base`),
      });
    }
  }

  const contextCandidates = config.contextMode === "diff"
    ? []
    : config.contextMode === "full"
      ? fullContextCandidates(tree, config.excludePatterns)
      : smartContextCandidates(reviewableFiles, changedFileContents, tree, knownPaths, config);

  const additionalContextFiles: ContextFile[] = [];
  for (const candidate of contextCandidates) {
    if (!contextBudget.hasRoom()) break;
    if (reviewableFiles.some((file) => file.filename === candidate.path)) continue;
    const content = await getFileText(octokit, headRepo, headRef, candidate.path, core.warning);
    const included = contextBudget.takeText(content, `context:${candidate.path}`);
    if (included !== null) additionalContextFiles.push({ ...candidate, content: included });
  }

  contextStats.context_files = additionalContextFiles.length + changedFileContents.length;
  contextStats.context_bytes = contextBudget.usedBytes;

  const reviewInput = buildReviewInput({
    pr,
    owner,
    repo,
    config,
    changedFileSummaries,
    changedFileContents,
    additionalContextFiles,
    skippedFiles,
    contextStats,
  });

  const normalized = normalizeEndpoint(config.baseUrl, config.apiMode);
  core.info(`Using ${normalized.mode} endpoint: ${redactUrl(normalized.endpoint)}`);
  if (config.reasoningEffort) core.info(`Using reasoning effort: ${config.reasoningEffort}`);
  core.info(`Review context: ${contextStats.context_files} file section(s), ${contextStats.context_bytes} bytes, ${usedPatchBytes} patch bytes.`);

  const aiResult = await callModelWithFallbacks({
    normalized,
    apiKey: config.apiKey,
    model: config.model,
    reasoningEffort: config.reasoningEffort,
    input: reviewInput,
  });

  const review = normalizeReview(parseJson(aiResult.text));
  const validation = validateFindings(review.findings, changedLineMap, knownPaths);
  const selectedEvent = chooseReviewEvent(validation.validFindings, config);
  const comments = buildInlineComments(validation.anchoredFindings, config.model).slice(0, 50);
  const body = buildReviewBody({
    marker,
    review,
    validation,
    selectedEvent,
    model: config.model,
    endpointMode: aiResult.mode,
    endpoint: aiResult.endpoint,
    contextStats,
    skippedFiles,
    commentsLimited: validation.anchoredFindings.length > comments.length,
  });

  const finalEvent = await submitReviewWithFallback({
    event: selectedEvent,
    comments,
    body,
    owner,
    repo,
    pullNumber: pr.number,
    commitId: pr.head.sha,
    octokit,
  });

  outputAndReturn(validation.validFindings.length, finalEvent, `Submitted ${finalEvent} review with ${validation.validFindings.length} finding(s).`);
}

async function submitReviewWithFallback(args: {
  event: Exclude<ReviewEvent, "SKIPPED">;
  comments: Array<{ path: string; line: number; side: "RIGHT"; body: string }>;
  body: string;
  owner: string;
  repo: string;
  pullNumber: number;
  commitId: string;
  octokit: ReturnType<typeof github.getOctokit>;
}): Promise<Exclude<ReviewEvent, "SKIPPED">> {
  try {
    await submitReview(args.octokit, args.owner, args.repo, args.pullNumber, args.commitId, args.event, args.comments, args.body);
    return args.event;
  } catch (error) {
    if (args.event === "APPROVE" || args.event === "REQUEST_CHANGES") {
      core.warning(`Could not submit ${args.event}; falling back to COMMENT: ${error instanceof Error ? error.message : String(error)}`);
      const fallbackBody = `${args.body}\n\nNote: The workflow attempted to submit \`${args.event}\`, but GitHub rejected that review event. Falling back to \`COMMENT\`.`;
      await submitReview(args.octokit, args.owner, args.repo, args.pullNumber, args.commitId, "COMMENT", args.comments, fallbackBody);
      return "COMMENT";
    }
    throw error;
  }
}
