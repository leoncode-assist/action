import { describe, expect, it } from "vitest";
import { buildModelPayload, normalizeEndpoint, parseJson } from "../src/model";

describe("normalizeEndpoint", () => {
  it("defaults a base URL to the Responses API", () => {
    expect(normalizeEndpoint("https://api.example.com", "auto")).toMatchObject({
      endpoint: "https://api.example.com/v1/responses",
      mode: "responses",
      explicitEndpoint: false,
    });
  });

  it("honors chat completions mode for base URLs", () => {
    expect(normalizeEndpoint("https://api.example.com/v1", "chat_completions")).toMatchObject({
      endpoint: "https://api.example.com/v1/chat/completions",
      mode: "chat_completions",
    });
  });

  it("detects explicit endpoints", () => {
    expect(normalizeEndpoint("https://api.example.com/v1/chat/completions", "auto")).toMatchObject({
      endpoint: "https://api.example.com/v1/chat/completions",
      mode: "chat_completions",
      explicitEndpoint: true,
    });
  });
});

describe("parseJson", () => {
  it("parses fenced JSON", () => {
    expect(parseJson("```json\n{\"summary\":\"ok\",\"findings\":[]}\n```")).toEqual({ summary: "ok", findings: [] });
  });

  it("extracts the first JSON object from surrounding text", () => {
    expect(parseJson("Here: {\"summary\":\"ok\",\"findings\":[]}")).toEqual({ summary: "ok", findings: [] });
  });
});

describe("buildModelPayload", () => {
  it("adds Responses API reasoning effort when configured", () => {
    expect(buildModelPayload("responses", "gpt-5.5", "{}", "plain", "medium")).toMatchObject({
      reasoning: { effort: "medium" },
    });
  });

  it("adds chat completions reasoning effort when configured", () => {
    expect(buildModelPayload("chat_completions", "deepseek-v4-pro", "{}", "plain", "high")).toMatchObject({
      reasoning_effort: "high",
    });
  });
});
