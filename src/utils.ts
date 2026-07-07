export function slugForMarker(value: string): string {
  return String(value || "model")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120) || "model";
}

export function byteLength(value: string | null | undefined): number {
  return Buffer.byteLength(String(value || ""), "utf8");
}

export function byteSlice(value: string | null | undefined, maxBytes: number): string {
  if (maxBytes <= 0) return "";
  const buffer = Buffer.from(String(value || ""), "utf8");
  return buffer.subarray(0, maxBytes).toString("utf8");
}

export function truncate(value: string | null | undefined, max: number): string {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

export function redactUrl(value: string): string {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return String(value).replace(/\/\/[^/@]+@/, "//");
  }
}

export function dirname(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}

export function basenameWithoutExt(path: string): string {
  const name = path.split("/").pop() || path;
  return name.replace(/\.(test|spec)\.[^.]+$/i, "").replace(/\.[^.]+$/i, "");
}

export function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

export function looksBinary(text: string): boolean {
  return text.includes("\u0000");
}

export function globToRegExp(pattern: string): RegExp {
  if (pattern.endsWith("/**")) {
    const prefix = pattern.slice(0, -3).replace(/[.+^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`^${prefix}(?:/.*)?$`);
  }
  let source = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  source = source.replace(/\*\*\//g, "(?:.*/)?");
  source = source.replace(/\*\*/g, ".*");
  source = source.replace(/\*/g, "[^/]*");
  return new RegExp(`^${source}$`);
}

export function isExcluded(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) => globToRegExp(pattern).test(path));
}

export function isProbablyTextPath(path: string): boolean {
  const lower = path.toLowerCase();
  const binaryExtensions = [
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".pdf",
    ".zip",
    ".gz",
    ".tar",
    ".tgz",
    ".7z",
    ".mp4",
    ".mov",
    ".avi",
    ".mp3",
    ".wav",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".class",
    ".jar",
    ".war",
    ".dll",
    ".exe",
    ".dmg",
    ".so",
    ".dylib",
    ".bin",
    ".wasm",
  ];
  return !binaryExtensions.some((extension) => lower.endsWith(extension));
}

export function isTestLike(path: string): boolean {
  return /(^|\/)(__tests__|tests?|spec)\//i.test(path) || /\.(test|spec)\.[^.]+$/i.test(path);
}

export function priorityForPath(path: string): number {
  if (/package\.json$|pyproject\.toml$|go\.mod$|Cargo\.toml$|pom\.xml$/.test(path)) return 0;
  if (isTestLike(path)) return 1;
  if (/\.(ts|tsx|js|jsx|py|go|rs|java|kt|cs|rb|php)$/.test(path)) return 2;
  return 3;
}
