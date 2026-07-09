import { describe, expect, it } from "vitest";
import { parseModelSpecs } from "../src/config";

describe("parseModelSpecs", () => {
  it("parses model-specific reasoning effort", () => {
    expect(parseModelSpecs("gpt-5.5(medium),deepseek-v4-pro(high)")).toEqual([
      { model: "gpt-5.5", reasoning_effort: "medium" },
      { model: "deepseek-v4-pro", reasoning_effort: "high" },
    ]);
  });

  it("uses a default reasoning effort for plain model names", () => {
    expect(parseModelSpecs("gpt-5.5,deepseek-v4-pro(high)", "medium")).toEqual([
      { model: "gpt-5.5", reasoning_effort: "medium" },
      { model: "deepseek-v4-pro", reasoning_effort: "high" },
    ]);
  });

  it("deduplicates by model and effort", () => {
    expect(parseModelSpecs("gpt-5.5(medium),gpt-5.5(medium),gpt-5.5(high)")).toEqual([
      { model: "gpt-5.5", reasoning_effort: "medium" },
      { model: "gpt-5.5", reasoning_effort: "high" },
    ]);
  });
});
