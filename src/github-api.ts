import type { getOctokit } from "@actions/github";
import type { RestEndpointMethodTypes } from "@octokit/plugin-rest-endpoint-methods";
import type { RepositoryRef, ReviewEvent, TreeEntry } from "./types";
import { looksBinary } from "./utils";

export type Octokit = ReturnType<typeof getOctokit>;
export type PullRequestFile = RestEndpointMethodTypes["pulls"]["listFiles"]["response"]["data"][number];

export async function listPreviousReviews(octokit: Octokit, owner: string, repo: string, pullNumber: number) {
  return octokit.paginate(octokit.rest.pulls.listReviews, {
    owner,
    repo,
    pull_number: pullNumber,
    per_page: 100,
  });
}

export async function listChangedFiles(octokit: Octokit, owner: string, repo: string, pullNumber: number): Promise<PullRequestFile[]> {
  return octokit.paginate(octokit.rest.pulls.listFiles, {
    owner,
    repo,
    pull_number: pullNumber,
    per_page: 100,
  });
}

export async function getTreeEntries(
  octokit: Octokit,
  repository: RepositoryRef,
  ref: string,
  warn: (message: string) => void,
): Promise<TreeEntry[]> {
  try {
    const commit = await octokit.rest.repos.getCommit({
      owner: repository.owner,
      repo: repository.repo,
      ref,
    });
    const treeSha = commit.data.commit.tree.sha;
    const tree = await octokit.rest.git.getTree({
      owner: repository.owner,
      repo: repository.repo,
      tree_sha: treeSha,
      recursive: "true",
    });
    return tree.data.tree
      .filter((entry) => entry.type === "blob" && entry.path)
      .map((entry) => ({ path: entry.path || "", size: entry.size || 0 }));
  } catch (error) {
    warn(`Could not read repository tree for ${repository.owner}/${repository.repo}@${ref}: ${errorMessage(error)}`);
    return [];
  }
}

export async function getFileText(
  octokit: Octokit,
  repository: RepositoryRef,
  ref: string,
  path: string,
  warn: (message: string) => void,
): Promise<string | null> {
  try {
    const response = await octokit.rest.repos.getContent({
      owner: repository.owner,
      repo: repository.repo,
      path,
      ref,
    });
    if (Array.isArray(response.data) || response.data.type !== "file" || !("content" in response.data) || !response.data.content) return null;
    if (response.data.size && response.data.size > 250000) return null;
    const encoding = response.data.encoding === "base64" ? "base64" : "utf8";
    const text = Buffer.from(response.data.content, encoding).toString("utf8");
    return looksBinary(text) ? null : text;
  } catch (error) {
    if (!isNotFound(error)) warn(`Could not read ${path}@${ref}: ${errorMessage(error)}`);
    return null;
  }
}

export async function submitReview(
  octokit: Octokit,
  owner: string,
  repo: string,
  pullNumber: number,
  commitId: string,
  event: Exclude<ReviewEvent, "SKIPPED">,
  comments: Array<{ path: string; line: number; side: "RIGHT"; body: string }>,
  body: string,
): Promise<void> {
  const params: RestEndpointMethodTypes["pulls"]["createReview"]["parameters"] = {
    owner,
    repo,
    pull_number: pullNumber,
    commit_id: commitId,
    event,
    body,
  };
  if (comments.length > 0 && event !== "APPROVE") params.comments = comments;
  await octokit.rest.pulls.createReview(params);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "status" in error && error.status === 404;
}
