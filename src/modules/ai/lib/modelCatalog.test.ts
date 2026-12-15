import { describe, expect, it } from "vitest";
import { PROVIDER_MODEL_SOURCES, parseModelIds } from "./modelCatalog";

describe("parseModelIds", () => {
  it("reads the OpenAI `data[].id` shape and sorts", () => {
    expect(
      parseModelIds({ data: [{ id: "b" }, { id: "a" }, { id: "c" }] }),
    ).toEqual(["a", "b", "c"]);
  });

  it("reads the Anthropic `data[].id` shape, ignoring display_name", () => {
    expect(
      parseModelIds({
        data: [
          { id: "claude-sonnet-5", display_name: "Claude Sonnet 5" },
          { id: "claude-opus-4-8", display_name: "Claude Opus 4.8" },
        ],
      }),
    ).toEqual(["claude-opus-4-8", "claude-sonnet-5"]);
  });

  it("reads the Ollama/Google `models[].name` shape and strips the prefix", () => {
    expect(
      parseModelIds({
        models: [{ name: "models/gemini-2.5-pro" }, { name: "llama3.2" }],
      }),
    ).toEqual(["gemini-2.5-pro", "llama3.2"]);
  });

  it("accepts bare string arrays", () => {
    expect(parseModelIds(["z", "a", "z"])).toEqual(["a", "z"]);
  });

  it("de-duplicates across shapes and drops blanks", () => {
    expect(
      parseModelIds({
        data: [{ id: "a" }, { id: "" }, { id: "  " }],
        models: [{ name: "a" }, { name: "b" }],
      }),
    ).toEqual(["a", "b"]);
  });

  it("returns an empty list for junk payloads", () => {
    expect(parseModelIds(null)).toEqual([]);
    expect(parseModelIds(42)).toEqual([]);
    expect(parseModelIds({ data: "nope", models: 7 })).toEqual([]);
  });
});

describe("PROVIDER_MODEL_SOURCES", () => {
  it("covers the OpenAI-compatible cloud providers and Anthropic", () => {
    expect(PROVIDER_MODEL_SOURCES.openai?.style).toBe("openai");
    expect(PROVIDER_MODEL_SOURCES.groq?.style).toBe("openai");
    expect(PROVIDER_MODEL_SOURCES.anthropic?.style).toBe("anthropic");
    expect(PROVIDER_MODEL_SOURCES["openai-compatible"]).toBeUndefined();
  });
});
