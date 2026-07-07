import { describe, expect, it } from "vitest";
import { chooseReviewEvent, validateFindings } from "../src/review";
import type { ReviewFinding } from "../src/types";

const finding: ReviewFinding = {
  path: "src/app.ts",
  line: 12,
  severity: "high",
  category: "bug",
  title: "State is overwritten",
  body: "This writes over the existing state on every call.",
  confidence: "high",
};

describe("validateFindings", () => {
  it("keeps valid findings and anchors only changed lines", () => {
    const result = validateFindings(
      [
        finding,
        { ...finding, line: 99, title: "Context issue" },
        { ...finding, path: "missing.ts", title: "Unknown path" },
      ],
      new Map([["src/app.ts", new Set([12])]]),
      new Set(["src/app.ts"]),
    );

    expect(result.validFindings).toHaveLength(2);
    expect(result.anchoredFindings).toHaveLength(1);
    expect(result.unanchoredFindings).toHaveLength(1);
    expect(result.discardedFindings).toHaveLength(1);
  });

  it("deduplicates findings at the same location with the same title", () => {
    const result = validateFindings([finding, finding], new Map([["src/app.ts", new Set([12])]]), new Set(["src/app.ts"]));

    expect(result.validFindings).toHaveLength(1);
  });
});

describe("chooseReviewEvent", () => {
  it("requests changes at or above threshold", () => {
    expect(chooseReviewEvent([finding], { approveOnNoFindings: true, requestChangesThreshold: "high" })).toBe("REQUEST_CHANGES");
  });

  it("comments below threshold", () => {
    expect(chooseReviewEvent([{ ...finding, severity: "medium" }], { approveOnNoFindings: true, requestChangesThreshold: "high" })).toBe("COMMENT");
  });

  it("approves clean reviews when enabled", () => {
    expect(chooseReviewEvent([], { approveOnNoFindings: true, requestChangesThreshold: "high" })).toBe("APPROVE");
  });
});
