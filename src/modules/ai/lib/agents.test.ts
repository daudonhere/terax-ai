import { describe, expect, it } from "vitest";
import {
  type Agent,
  BUILTIN_AGENTS,
  composeAgentPrompt,
  findAgent,
  materializeAgents,
  normalizeAgent,
} from "./agents";

const custom: Agent = {
  id: "a-1",
  name: "Mine",
  description: "",
  instructions: "",
  icon: "spark",
  builtIn: false,
};

const all = [...BUILTIN_AGENTS, custom];

describe("BUILTIN_AGENTS", () => {
  it("all carry unique ids and the builtIn flag", () => {
    const ids = BUILTIN_AGENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(BUILTIN_AGENTS.every((a) => a.builtIn)).toBe(true);
  });
});

describe("findAgent", () => {
  it("returns the agent whose id matches", () => {
    expect(findAgent(all, "a-1")).toBe(custom);
  });

  it("falls back to the first builtin for a missing id", () => {
    expect(findAgent(all, "does-not-exist")).toBe(BUILTIN_AGENTS[0]);
  });

  it("falls back to the first builtin for null, undefined, or empty id", () => {
    expect(findAgent(all, null)).toBe(BUILTIN_AGENTS[0]);
    expect(findAgent(all, undefined)).toBe(BUILTIN_AGENTS[0]);
    expect(findAgent(all, "")).toBe(BUILTIN_AGENTS[0]);
  });
});

describe("normalizeAgent", () => {
  it("fills persona fields and arrays that older agents lack", () => {
    const legacy = {
      id: "l",
      name: "Legacy",
      description: "",
      instructions: "",
      icon: "spark",
      builtIn: false,
    } as Agent;
    const n = normalizeAgent(legacy);
    expect(n.persona).toBe("");
    expect(n.soul).toBe("");
    expect(n.jobdesk).toBe("");
    expect(n.skills).toEqual([]);
    expect(n.profile).toEqual([]);
    expect(n.mcpServers).toEqual([]);
  });
});

describe("materializeAgents", () => {
  it("seeds builtins first and appends user agents", () => {
    const seeded = materializeAgents([custom]);
    expect(seeded.map((a) => a.id)).toEqual([
      ...BUILTIN_AGENTS.map((a) => a.id),
      custom.id,
    ]);
  });

  it("keeps a user override of a builtin id in place of the default", () => {
    const override = { ...BUILTIN_AGENTS[0], name: "Custom Coder" };
    const seeded = materializeAgents([override]);
    expect(seeded).toHaveLength(BUILTIN_AGENTS.length);
    expect(seeded[0].name).toBe("Custom Coder");
  });
});

describe("composeAgentPrompt", () => {
  const agent: Agent = {
    id: "x",
    name: "X",
    description: "",
    instructions: "Follow the extra rules.",
    icon: "spark",
    builtIn: false,
    persona: "Direct senior engineer.",
    soul: "Correctness over cleverness.",
    jobdesk: "Review changes and ship fixes.",
    skills: [
      { id: "1", name: "Reviewing", description: "Spot regressions." },
      { id: "2", name: "", description: "ignored blank row" },
    ],
    profile: [{ id: "1", key: "Role", value: "Staff engineer" }],
    mcpServers: [
      {
        id: "m",
        name: "files",
        transport: "stdio",
        command: "npx",
        args: "",
        url: "",
        env: "",
        enabled: true,
      },
    ],
  };

  it("renders persona sections, skills, profile and instructions", () => {
    const out = composeAgentPrompt(agent);
    expect(out).toContain("## PERSONA\nDirect senior engineer.");
    expect(out).toContain(
      "## SOUL (core values)\nCorrectness over cleverness.",
    );
    expect(out).toContain(
      "## RESPONSIBILITIES\nReview changes and ship fixes.",
    );
    expect(out).toContain("## SKILLS\n- Reviewing: Spot regressions.");
    expect(out).toContain("## PROFILE\n- Role: Staff engineer");
    expect(out).toContain("Follow the extra rules.");
  });

  it("drops blank rows and excludes MCP config from the prompt", () => {
    const out = composeAgentPrompt(agent);
    expect(out).not.toContain("ignored blank row");
    expect(out).not.toContain("MCP");
    expect(out).not.toContain("npx");
  });

  it("returns an empty string for an agent with no content", () => {
    expect(composeAgentPrompt({ ...custom, instructions: "" })).toBe("");
  });
});
