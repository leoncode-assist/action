import { describe, expect, it } from "vitest";
import { parseChangedLines } from "../src/diff";

describe("parseChangedLines", () => {
  it("returns only added line numbers from unified diffs", () => {
    const patch = [
      "@@ -1,4 +1,5 @@",
      " unchanged",
      "-removed",
      "+added one",
      " context",
      "+added two",
      "\\ No newline at end of file",
    ].join("\n");

    expect(Array.from(parseChangedLines(patch))).toEqual([2, 4]);
  });

  it("handles multiple hunks", () => {
    const patch = [
      "@@ -10,2 +10,3 @@",
      " keep",
      "+new",
      "@@ -30,1 +31,2 @@",
      "+another",
    ].join("\n");

    expect(Array.from(parseChangedLines(patch))).toEqual([11, 31]);
  });
});
