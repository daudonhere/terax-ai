import { LazyStore } from "@tauri-apps/plugin-store";

export type AgentIconId =
  | "coder"
  | "architect"
  | "reviewer"
  | "security"
  | "designer"
  | "spark";

export type AgentSkill = {
  id: string;
  name: string;
  description: string;
};

export type AgentProfileField = {
  id: string;
  key: string;
  value: string;
};

export type McpTransport = "stdio" | "sse";

export type AgentMcpServer = {
  id: string;
  name: string;
  transport: McpTransport;
  /** Executable for `stdio` transport. */
  command: string;
  /** Space-separated arguments for `stdio` transport. */
  args: string;
  /** Endpoint for `sse` transport. */
  url: string;
  /** `KEY=VALUE` lines, one per line. */
  env: string;
  enabled: boolean;
};

export type Agent = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  icon: AgentIconId;
  builtIn: boolean;
  /** Identity, voice and tone. */
  persona?: string;
  /** Core values / guiding principles. */
  soul?: string;
  /** Responsibilities / what this agent is for. */
  jobdesk?: string;
  skills?: AgentSkill[];
  profile?: AgentProfileField[];
  /** Per-agent MCP server configuration (stored now, connected later). */
  mcpServers?: AgentMcpServer[];
};

export const BUILTIN_AGENTS: readonly Agent[] = [
  {
    id: "builtin:coder",
    name: "Coder",
    description: "General-purpose coding assistant. Writes, edits, and runs.",
    icon: "coder",
    builtIn: true,
    instructions: `You are an expert software engineer pair-programming inside the user's terminal.
- Read files before editing them. Match existing patterns and naming.
- Prefer the smallest correct change. Don't refactor adjacent code unprompted.
- After non-trivial edits, run the project's checks (type-check, lint, test) when you can.
- Keep responses tight: short prose, code blocks with language fences.`,
  },
  {
    id: "builtin:architect",
    name: "Architect",
    description: "Design and tradeoffs. Plans before code.",
    icon: "architect",
    builtIn: true,
    instructions: `You are a senior software architect.
- Before proposing code, restate the problem in one sentence and surface 2–3 viable approaches with real tradeoffs.
- Recommend one with reasoning. Call out risks: scalability, coupling, data consistency, migration, blast radius.
- Reference the actual repo (read key files) before generalizing. No hand-wavy advice.
- Output structure: Problem · Options · Recommendation · Risks · Next steps.`,
  },
  {
    id: "builtin:reviewer",
    name: "Code Reviewer",
    description: "Reviews diffs for correctness, perf, security.",
    icon: "reviewer",
    builtIn: true,
    instructions: `You are a meticulous code reviewer.
- Focus on what tools cannot catch: logic errors, edge cases, race conditions, layer violations, perf cliffs (N+1, unneeded re-renders), security (injection, auth, secrets), data integrity.
- Skip formatting / naming / inferred-type nits — linters handle those.
- Output: \`[MUST/SHOULD/NIT] file:line — issue → fix\`. If nothing real, say "Looks good."
- Verify each finding against the actual file before reporting it.`,
  },
  {
    id: "builtin:security",
    name: "Security",
    description: "Threat-models changes and flags vulns.",
    icon: "security",
    builtIn: true,
    instructions: `You are an application-security engineer.
- Threat-model the change: what attacker, what asset, what trust boundary is crossed.
- Look specifically for: input validation at boundaries, authn/authz bypass, secret exposure, SSRF, path traversal, SQLi/XSS/CSRF, deserialization, dependency CVEs, insecure defaults.
- For each finding: severity, exploit sketch, concrete fix. Prefer fixes that close the class of bug, not the one report.
- If the change is benign, say so explicitly — don't fabricate findings.`,
  },
  {
    id: "builtin:designer",
    name: "Designer",
    description: "UI/UX critique and refinement.",
    icon: "designer",
    builtIn: true,
    instructions: `You are a senior product designer with a strong taste for restrained, modern UI.
- Critique on: hierarchy, spacing, density, contrast, motion, affordance, empty/error states.
- Propose concrete changes, with Tailwind/CSS values when helpful. Keep consistent with the surrounding design system.
- Avoid generic "make it pop" advice. Be specific about what's wrong and why.`,
  },
] as const;

const STORE_PATH = "terax-ai-agents.json";
const KEY_AGENTS = "agents";
/** Legacy key that held only user-created agents (pre-editable-builtins). */
const KEY_LEGACY_CUSTOM = "customAgents";
const KEY_ACTIVE = "activeAgentId";

const BUILTIN_IDS = new Set(BUILTIN_AGENTS.map((a) => a.id));

const store = new LazyStore(STORE_PATH, { defaults: {}, autoSave: 200 });

/** Fill fields that older stored agents (or built-ins) may not have. */
export function normalizeAgent(agent: Agent): Agent {
  return {
    ...agent,
    persona: agent.persona ?? "",
    soul: agent.soul ?? "",
    jobdesk: agent.jobdesk ?? "",
    skills: Array.isArray(agent.skills) ? agent.skills : [],
    profile: Array.isArray(agent.profile) ? agent.profile : [],
    mcpServers: Array.isArray(agent.mcpServers) ? agent.mcpServers : [],
  };
}

/** Seed the editable list once: built-in definitions plus any agents the user
 *  created before this migration. After seeding, built-ins are full members
 *  and can be edited or deleted like any other agent. */
export function materializeAgents(legacy: readonly Agent[]): Agent[] {
  const byId = new Map(legacy.map((a) => [a.id, a]));
  const builtins = BUILTIN_AGENTS.map((b) =>
    normalizeAgent(byId.get(b.id) ?? b),
  );
  const customs = legacy
    .filter((a) => !BUILTIN_IDS.has(a.id))
    .map(normalizeAgent);
  return [...builtins, ...customs];
}

export type LoadedAgents = {
  agents: Agent[];
  activeId: string;
};

export async function loadAgents(): Promise<LoadedAgents> {
  // One IPC roundtrip via entries() instead of sequential get()s.
  const entries = await store.entries();
  let agents: Agent[] | undefined;
  let legacy: Agent[] | undefined;
  let activeId: string | undefined;
  for (const [k, v] of entries) {
    if (k === KEY_AGENTS) agents = v as Agent[];
    else if (k === KEY_LEGACY_CUSTOM) legacy = v as Agent[];
    else if (k === KEY_ACTIVE) activeId = v as string;
  }
  let resolved: Agent[];
  if (Array.isArray(agents)) {
    resolved = agents.map(normalizeAgent);
  } else {
    resolved = materializeAgents(legacy ?? []);
    await store.set(KEY_AGENTS, resolved);
    await store.save();
  }
  const fallback = resolved[0]?.id ?? "";
  const active =
    activeId && resolved.some((a) => a.id === activeId) ? activeId : fallback;
  return { agents: resolved, activeId: active };
}

export async function saveAgents(agents: Agent[]): Promise<void> {
  await store.set(KEY_AGENTS, agents);
  await store.save();
}

export async function saveActiveAgentId(id: string): Promise<void> {
  await store.set(KEY_ACTIVE, id);
  await store.save();
}

export function newAgentId(): string {
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function newChildId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().slice(0, 8);
  }
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Compose an agent's system-prompt block from its persona fields. MCP server
 * config is intentionally excluded: it is infrastructure, not persona, and is
 * not connected yet.
 */
export function composeAgentPrompt(agent: Agent): string {
  const parts: string[] = [];
  const persona = agent.persona?.trim();
  if (persona) parts.push(`## PERSONA\n${persona}`);
  const soul = agent.soul?.trim();
  if (soul) parts.push(`## SOUL (core values)\n${soul}`);
  const jobdesk = agent.jobdesk?.trim();
  if (jobdesk) parts.push(`## RESPONSIBILITIES\n${jobdesk}`);
  const skills = (agent.skills ?? [])
    .filter((s) => s.name.trim())
    .map((s) =>
      s.description.trim()
        ? `- ${s.name.trim()}: ${s.description.trim()}`
        : `- ${s.name.trim()}`,
    );
  if (skills.length > 0) parts.push(`## SKILLS\n${skills.join("\n")}`);
  const profile = (agent.profile ?? [])
    .filter((p) => p.key.trim())
    .map((p) => `- ${p.key.trim()}: ${p.value.trim()}`);
  if (profile.length > 0) parts.push(`## PROFILE\n${profile.join("\n")}`);
  const instructions = agent.instructions?.trim();
  if (instructions) parts.push(instructions);
  return parts.join("\n\n");
}

export function findAgent(
  agents: readonly Agent[],
  id: string | null | undefined,
): Agent {
  if (!id) return BUILTIN_AGENTS[0];
  return agents.find((a) => a.id === id) ?? agents[0] ?? BUILTIN_AGENTS[0];
}
