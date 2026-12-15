import { emit, listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import {
  loadAgents,
  materializeAgents,
  newAgentId,
  saveActiveAgentId,
  saveAgents,
  type Agent,
} from "../lib/agents";

const CHANGED_EVENT = "terax://ai-agents-changed";

type AgentsState = {
  hydrated: boolean;
  /** Full editable list (built-ins are materialized here and editable). */
  agents: Agent[];
  activeId: string;
  hydrate: () => Promise<void>;
  setActiveId: (id: string) => void;
  upsert: (agent: Agent) => void;
  remove: (id: string) => void;
  /** Replace the list with the built-in definitions. */
  resetToDefaults: () => void;
};

let initialized = false;

function broadcast(): void {
  void emit(CHANGED_EVENT);
}

export const useAgentsStore = create<AgentsState>((set, get) => ({
  hydrated: false,
  agents: [],
  activeId: "",
  hydrate: async () => {
    if (initialized) return;
    initialized = true;
    const { agents, activeId } = await loadAgents();
    set({ agents, activeId, hydrated: true });

    void listen(CHANGED_EVENT, async () => {
      const fresh = await loadAgents();
      set({ agents: fresh.agents, activeId: fresh.activeId });
    });
  },
  setActiveId: (id) => {
    set({ activeId: id });
    void saveActiveAgentId(id).then(broadcast);
  },
  upsert: (agent) => {
    const list = get().agents;
    const idx = list.findIndex((a) => a.id === agent.id);
    const next =
      idx === -1
        ? [...list, agent]
        : list.map((a) => (a.id === agent.id ? agent : a));
    set({ agents: next });
    void saveAgents(next).then(broadcast);
  },
  remove: (id) => {
    const list = get().agents.filter((a) => a.id !== id);
    // Keep at least one agent so the picker and prompt always resolve one.
    if (list.length === 0) return;
    set({ agents: list });
    const active = get().activeId;
    if (active === id || !list.some((a) => a.id === active)) {
      const next = list[0].id;
      set({ activeId: next });
      void saveActiveAgentId(next);
    }
    void saveAgents(list).then(broadcast);
  },
  resetToDefaults: () => {
    const agents = materializeAgents([]);
    const activeId = agents[0]?.id ?? "";
    set({ agents, activeId });
    if (activeId) void saveActiveAgentId(activeId);
    void saveAgents(agents).then(broadcast);
  },
}));

export { newAgentId };
