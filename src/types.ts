export type ApiMode = "auto" | "responses" | "chat_completions";
export type EndpointMode = "responses" | "chat_completions";
export type ContextMode = "diff" | "smart" | "full";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type ReasoningEffort = "minimal" | "low" | "medium" | "high";
export type Category = "bug" | "security" | "performance" | "logic_gap" | "test_gap" | "maintainability";
export type Confidence = "high" | "medium" | "low";
export type ReviewEvent = "APPROVE" | "COMMENT" | "REQUEST_CHANGES" | "SKIPPED";

export interface ReviewConfig {
  githubToken: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  reasoningEffort: ReasoningEffort | "";
  apiMode: ApiMode;
  contextMode: ContextMode;
  requestChangesThreshold: Severity;
  approveOnNoFindings: boolean;
  maxFiles: number;
  maxContextFiles: number;
  maxPatchBytes: number;
  maxContextBytes: number;
  excludePatterns: string[];
  customInstructions: string;
}

export interface RepositoryRef {
  owner: string;
  repo: string;
}

export interface TreeEntry {
  path: string;
  size: number;
}

export interface ChangedFileSummary {
  path: string;
  previous_path: string | null;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  changed_lines: number[];
  patch: string;
}

export interface ChangedFileContent {
  path: string;
  previous_path: string | null;
  status: string;
  head_content: string | null;
  base_content: string | null;
}

export interface ContextFile {
  path: string;
  reason: string;
  content: string;
}

export interface SkippedFile {
  path: string;
  reason: string;
}

export interface ContextStats {
  changed_files: number;
  skipped_files: number;
  context_files: number;
  context_bytes: number;
  context_mode: ContextMode;
}

export interface ReviewFinding {
  path: string;
  line: number;
  severity: Severity;
  category: Category;
  title: string;
  body: string;
  confidence: Confidence;
}

export interface ReviewResult {
  summary: string;
  findings: ReviewFinding[];
}

export interface ValidationResult {
  validFindings: ReviewFinding[];
  anchoredFindings: ReviewFinding[];
  unanchoredFindings: ReviewFinding[];
  discardedFindings: Array<{ finding: unknown; reason: string }>;
}
