import * as core from "@actions/core";
import type { ApiMode, ContextMode, ReasoningEffort, ReviewConfig, Severity } from "./types";

const apiModes = ["auto", "responses", "chat_completions"] as const;
const contextModes = ["diff", "smart", "full"] as const;
const severities = ["critical", "high", "medium", "low", "info"] as const;
const reasoningEfforts = ["minimal", "low", "medium", "high"] as const;

export function getActionConfig(): ReviewConfig {
  return {
    githubToken: requiredInput("github_token"),
    apiKey: requiredInput("api_key"),
    baseUrl: requiredInput("base_url"),
    model: requiredInput("model"),
    reasoningEffort: optionalEnumInput("reasoning_effort", reasoningEfforts),
    apiMode: enumInput("api_mode", apiModes, "auto"),
    contextMode: enumInput("context_mode", contextModes, "smart"),
    requestChangesThreshold: enumInput("request_changes_threshold", severities, "high"),
    approveOnNoFindings: booleanInput("approve_on_no_findings", true),
    maxFiles: positiveIntInput("max_files", 50),
    maxContextFiles: positiveIntInput("max_context_files", 60),
    maxPatchBytes: positiveIntInput("max_patch_bytes", 180000),
    maxContextBytes: positiveIntInput("max_context_bytes", 420000),
    excludePatterns: parsePatterns(core.getInput("exclude_patterns")),
    customInstructions: core.getInput("custom_instructions"),
  };
}

export function parseModelList(value: string): string[] {
  return Array.from(new Set(String(value).split(/[,\n]+/).map((model) => model.trim()).filter(Boolean)));
}

export interface ModelSpec {
  model: string;
  reasoning_effort: ReasoningEffort | "";
}

export function parseModelSpecs(value: string, defaultReasoningEffort = ""): ModelSpec[] {
  const seen = new Set<string>();
  const specs: ModelSpec[] = [];
  for (const rawItem of String(value).split(/[,\n]+/)) {
    const item = rawItem.trim();
    if (!item) continue;

    const match = /^(.+?)\((minimal|low|medium|high)\)$/.exec(item);
    const model = (match ? match[1] : item).trim();
    const reasoning_effort = normalizeReasoningEffort(match ? match[2] : defaultReasoningEffort);
    if (!model) continue;

    const key = `${model}:${reasoning_effort}`;
    if (seen.has(key)) continue;
    seen.add(key);
    specs.push({ model, reasoning_effort });
  }
  return specs;
}

function requiredInput(name: string): string {
  const value = core.getInput(name, { required: true }).trim();
  if (!value) throw new Error(`Input '${name}' is required.`);
  return value;
}

function booleanInput(name: string, fallback: boolean): boolean {
  const raw = core.getInput(name);
  if (!raw) return fallback;
  return raw.toLowerCase() === "true";
}

function positiveIntInput(name: string, fallback: number): number {
  const raw = core.getInput(name);
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function enumInput<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = (core.getInput(name) || fallback).trim().toLowerCase();
  return allowed.includes(value as T) ? value as T : fallback;
}

function optionalEnumInput<T extends string>(name: string, allowed: readonly T[]): T | "" {
  const value = core.getInput(name).trim().toLowerCase();
  return allowed.includes(value as T) ? value as T : "";
}

function normalizeReasoningEffort(value: string): ReasoningEffort | "" {
  const normalized = String(value || "").trim().toLowerCase();
  return reasoningEfforts.includes(normalized as ReasoningEffort) ? normalized as ReasoningEffort : "";
}

function parsePatterns(value: string): string[] {
  return String(value)
    .split(/[\n,]+/)
    .map((pattern) => pattern.trim())
    .filter(Boolean);
}

export function isApiMode(value: string): value is ApiMode {
  return apiModes.includes(value as ApiMode);
}

export function isContextMode(value: string): value is ContextMode {
  return contextModes.includes(value as ContextMode);
}

export function isSeverity(value: string): value is Severity {
  return severities.includes(value as Severity);
}

export function isReasoningEffort(value: string): value is ReasoningEffort {
  return reasoningEfforts.includes(value as ReasoningEffort);
}
