import { describe, expect, it } from "vitest";
import { isExcluded, slugForMarker } from "../src/utils";

describe("slugForMarker", () => {
  it("creates stable marker-safe slugs", () => {
    expect(slugForMarker("openai/gpt-5 mini")).toBe("openai-gpt-5-mini");
  });
});

describe("isExcluded", () => {
  it("matches default-style glob patterns", () => {
    expect(isExcluded("src/app.min.js", ["**/*.min.js"])).toBe(true);
    expect(isExcluded("node_modules/lib/index.js", ["node_modules/**"])).toBe(true);
    expect(isExcluded("src/app.ts", ["**/*.min.js"])).toBe(false);
  });
});
