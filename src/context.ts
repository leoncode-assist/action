import type { ChangedFileContent, ContextFile, ReviewConfig, TreeEntry } from "./types";
import { basenameWithoutExt, dirname, isExcluded, isProbablyTextPath, isTestLike, normalizePath, priorityForPath } from "./utils";

export interface ContextBudget {
  usedFiles: number;
  usedBytes: number;
  seen: Set<string>;
  hasRoom(): boolean;
  takeText(value: string | null | undefined, key: string): string | null;
}

export function createBudget(maxFiles: number, maxBytes: number): ContextBudget {
  return {
    usedFiles: 0,
    usedBytes: 0,
    seen: new Set<string>(),
    hasRoom() {
      return this.usedFiles < maxFiles && this.usedBytes < maxBytes;
    },
    takeText(value, key) {
      if (value === null || value === undefined) return null;
      if (this.seen.has(key)) return null;
      if (this.usedFiles >= maxFiles) return null;
      const text = String(value);
      if (!text || text.includes("\u0000")) return null;
      const remaining = maxBytes - this.usedBytes;
      if (remaining <= 0) return null;
      const included = Buffer.byteLength(text, "utf8") > remaining
        ? `${Buffer.from(text, "utf8").subarray(0, remaining).toString("utf8")}\n[file truncated by max_context_bytes]`
        : text;
      this.usedFiles += 1;
      this.usedBytes += Buffer.byteLength(included, "utf8");
      this.seen.add(key);
      return included;
    },
  };
}

export function fullContextCandidates(tree: TreeEntry[], excludePatterns: string[]): Array<Omit<ContextFile, "content">> {
  return tree
    .filter((entry) => entry.size <= 120000)
    .filter((entry) => isProbablyTextPath(entry.path))
    .filter((entry) => !isExcluded(entry.path, excludePatterns))
    .sort((a, b) => priorityForPath(a.path) - priorityForPath(b.path))
    .map((entry) => ({ path: entry.path, reason: "full repository context" }));
}

export function smartContextCandidates(
  changedFiles: Array<{ filename: string }>,
  changedContents: ChangedFileContent[],
  tree: TreeEntry[],
  knownPaths: Set<string>,
  config: Pick<ReviewConfig, "excludePatterns">,
): Array<Omit<ContextFile, "content">> {
  const candidates = new Map<string, Omit<ContextFile, "content">>();
  const add = (path: string, reason: string) => {
    if (!path || !knownPaths.has(path)) return;
    if (!isProbablyTextPath(path) || isExcluded(path, config.excludePatterns)) return;
    if (!candidates.has(path)) candidates.set(path, { path, reason });
  };

  for (const path of [
    "package.json",
    "tsconfig.json",
    "jsconfig.json",
    "pnpm-workspace.yaml",
    "pyproject.toml",
    "requirements.txt",
    "go.mod",
    "Cargo.toml",
    "pom.xml",
    "build.gradle",
    "settings.gradle",
    "Dockerfile",
    "docker-compose.yml",
    ".github/dependabot.yml",
  ]) {
    add(path, "project configuration");
  }

  const treePaths = tree.map((entry) => entry.path);
  for (const file of changedFiles) {
    const dir = dirname(file.filename);
    const base = basenameWithoutExt(file.filename);
    for (const path of treePaths) {
      if (dirname(path) === dir && isTestLike(path)) add(path, "same-directory test");
      if (basenameWithoutExt(path) === base && isTestLike(path)) add(path, "related test");
    }
  }

  for (const item of changedContents) {
    const content = [item.head_content, item.base_content].filter(Boolean).join("\n");
    for (const relativeImport of extractRelativeImports(content)) {
      for (const resolved of resolveImport(item.path, relativeImport, knownPaths)) {
        add(resolved, "imported by changed file");
      }
    }
  }

  return Array.from(candidates.values()).sort((a, b) => priorityForPath(a.path) - priorityForPath(b.path));
}

export function extractRelativeImports(content: string): string[] {
  const imports = new Set<string>();
  const regexes = [
    /from\s+["'](\.{1,2}\/[^"']+)["']/g,
    /import\s*\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g,
    /require\s*\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g,
    /@import\s+["'](\.{1,2}\/[^"']+)["']/g,
  ];
  for (const regex of regexes) {
    let match;
    while ((match = regex.exec(content)) !== null) imports.add(match[1]);
  }
  return Array.from(imports);
}

export function resolveImport(fromPath: string, importPath: string, knownPaths: Set<string>): string[] {
  const fromDir = dirname(fromPath);
  const normalized = normalizePath(`${fromDir}/${importPath}`);
  const extensions = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".py", ".go", ".rs", ".java", ".kt", ".cs", ".rb", ".php", ".css", ".scss"];
  const candidates: string[] = [];
  for (const extension of extensions) candidates.push(`${normalized}${extension}`);
  for (const extension of extensions.filter(Boolean)) candidates.push(`${normalized}/index${extension}`);
  return candidates.filter((candidate) => knownPaths.has(candidate));
}
