import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { AGENT_ICONS } from "@/modules/ai/components/AgentSwitcher";
import {
  type Agent,
  type AgentIconId,
  type AgentMcpServer,
  type AgentProfileField,
  type AgentSkill,
  type McpTransport,
  newChildId,
} from "@/modules/ai/lib/agents";
import {
  isValidHandle,
  normalizeHandle,
  type Snippet,
} from "@/modules/ai/lib/snippets";
import { newAgentId, useAgentsStore } from "@/modules/ai/store/agentsStore";
import {
  newSnippetId,
  useSnippetsStore,
} from "@/modules/ai/store/snippetsStore";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { setCustomInstructions } from "@/modules/settings/store";
import {
  Add01Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Edit02Icon,
  RefreshIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState } from "react";
import { SectionHeader } from "../components/SectionHeader";

const ICON_OPTIONS: AgentIconId[] = [
  "coder",
  "architect",
  "reviewer",
  "security",
  "designer",
  "spark",
];

function blankAgent(): Agent {
  return {
    id: newAgentId(),
    name: "New agent",
    description: "",
    instructions: "",
    icon: "spark",
    builtIn: false,
    persona: "",
    soul: "",
    jobdesk: "",
    skills: [],
    profile: [],
    mcpServers: [],
  };
}

export function AgentsSection() {
  const customInstructions = usePreferencesStore((s) => s.customInstructions);
  const agents = useAgentsStore((s) => s.agents);
  const activeAgentId = useAgentsStore((s) => s.activeId);
  const setActiveAgentId = useAgentsStore((s) => s.setActiveId);
  const upsertAgent = useAgentsStore((s) => s.upsert);
  const removeAgent = useAgentsStore((s) => s.remove);
  const resetToDefaults = useAgentsStore((s) => s.resetToDefaults);
  const hydrateAgents = useAgentsStore((s) => s.hydrate);

  const snippets = useSnippetsStore((s) => s.snippets);
  const upsertSnippet = useSnippetsStore((s) => s.upsert);
  const removeSnippet = useSnippetsStore((s) => s.remove);
  const hydrateSnippets = useSnippetsStore((s) => s.hydrate);

  useEffect(() => {
    void hydrateAgents();
    void hydrateSnippets();
  }, [hydrateAgents, hydrateSnippets]);

  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Agent | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [editingSnippet, setEditingSnippet] = useState<Snippet | null>(null);

  return (
    <div className="flex flex-col gap-7">
      <SectionHeader
        title="Agents"
        description="Personas and snippets the AI uses. Switch agents from the input bar."
      />

      <CustomInstructionsBlock value={customInstructions} />

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label>Agents</Label>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1.5 px-2 text-[11px] text-muted-foreground"
              onClick={() => setResetOpen(true)}
              title="Restore the built-in agents"
            >
              <HugeiconsIcon icon={RefreshIcon} size={12} strokeWidth={1.75} />
              Reset defaults
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2 text-[11px]"
              onClick={() => setEditingAgent(blankAgent())}
            >
              <HugeiconsIcon icon={Add01Icon} size={12} strokeWidth={1.75} />
              New agent
            </Button>
          </div>
        </div>
        {agents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-8 text-center text-[11px] text-muted-foreground">
            No agents. Create one or reset to defaults.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {agents.map((a) => (
              <AgentCard
                key={a.id}
                agent={a}
                active={a.id === activeAgentId}
                onActivate={() => setActiveAgentId(a.id)}
                onEdit={() => setEditingAgent(a)}
                onDelete={agents.length > 1 ? () => setPendingDelete(a) : null}
              />
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <Label>Snippets</Label>
            <span className="text-[10.5px] text-muted-foreground">
              Reusable instructions you can drop into any prompt with{" "}
              <code className="rounded bg-muted/50 px-1 font-mono">
                #handle
              </code>
              .
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1.5 px-2 text-[11px]"
            onClick={() =>
              setEditingSnippet({
                id: newSnippetId(),
                handle: "",
                name: "",
                description: "",
                content: "",
              })
            }
          >
            <HugeiconsIcon icon={Add01Icon} size={12} strokeWidth={1.75} />
            New snippet
          </Button>
        </div>

        {snippets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-6 text-center text-[11px] text-muted-foreground">
            No snippets yet. Create one and insert it with{" "}
            <code className="font-mono">#handle</code> in the AI input.
          </div>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {snippets.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-card/60 px-3 py-2"
              >
                <code className="rounded bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                  #{s.handle}
                </code>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[12px] font-medium">
                    {s.name}
                  </span>
                  {s.description ? (
                    <span className="truncate text-[10.5px] text-muted-foreground">
                      {s.description}
                    </span>
                  ) : null}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  onClick={() => setEditingSnippet(s)}
                  title="Edit"
                >
                  <HugeiconsIcon
                    icon={Edit02Icon}
                    size={12}
                    strokeWidth={1.75}
                  />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-muted-foreground hover:text-destructive"
                  onClick={() => removeSnippet(s.id)}
                  title="Delete"
                >
                  <HugeiconsIcon
                    icon={Delete02Icon}
                    size={12}
                    strokeWidth={1.75}
                  />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AgentEditorDialog
        agent={editingAgent}
        existing={agents}
        onClose={() => setEditingAgent(null)}
        onSave={(a) => {
          upsertAgent(a);
          setEditingAgent(null);
        }}
      />
      <SnippetEditorDialog
        snippet={editingSnippet}
        existing={snippets}
        onClose={() => setEditingSnippet(null)}
        onSave={(s) => {
          upsertSnippet(s);
          setEditingSnippet(null);
        }}
      />

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => {
          if (!o) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[14px]">
              Delete agent?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12px]">
              {pendingDelete?.name
                ? `“${pendingDelete.name}” will be removed permanently.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" size="sm">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              size="sm"
              variant="destructive"
              onClick={() => {
                if (pendingDelete) removeAgent(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[14px]">
              Reset agents to defaults?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12px]">
              All current agents (including your custom ones) are replaced by
              the built-in definitions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" size="sm">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              size="sm"
              variant="destructive"
              onClick={() => {
                resetToDefaults();
                setResetOpen(false);
              }}
            >
              Reset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AgentCard({
  agent,
  active,
  onActivate,
  onEdit,
  onDelete,
}: {
  agent: Agent;
  active: boolean;
  onActivate: () => void;
  onEdit: () => void;
  onDelete: (() => void) | null;
}) {
  const Icon = AGENT_ICONS[agent.icon] ?? SparklesIcon;
  return (
    <div
      className={cn(
        "group relative flex flex-col gap-1.5 rounded-lg border bg-card/60 px-3 py-2.5 transition-colors",
        active
          ? "border-foreground/30 ring-1 ring-foreground/10"
          : "border-border/60 hover:border-border",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted/40">
          <HugeiconsIcon icon={Icon} size={14} strokeWidth={1.5} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 text-[12.5px] font-medium">
            {agent.name}
            {agent.builtIn ? (
              <span className="rounded bg-muted/50 px-1 py-0.5 text-[9px] tracking-wide text-muted-foreground uppercase">
                Built-in
              </span>
            ) : null}
          </span>
          <span className="line-clamp-2 text-[10.5px] leading-relaxed text-muted-foreground">
            {agent.description}
          </span>
        </div>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-1">
        <Button
          size="sm"
          variant={active ? "default" : "outline"}
          onClick={onActivate}
          className="h-6 gap-1 px-2 text-[10.5px]"
        >
          {active ? (
            <>
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                size={10}
                strokeWidth={2}
              />
              Active
            </>
          ) : (
            "Use agent"
          )}
        </Button>
        <div className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <Button
            size="icon"
            variant="ghost"
            className="size-6"
            onClick={onEdit}
            title="Edit"
          >
            <HugeiconsIcon icon={Edit02Icon} size={11} strokeWidth={1.75} />
          </Button>
          {onDelete ? (
            <Button
              size="icon"
              variant="ghost"
              className="size-6 text-muted-foreground hover:text-destructive"
              onClick={onDelete}
              title="Delete"
            >
              <HugeiconsIcon icon={Delete02Icon} size={11} strokeWidth={1.75} />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AgentEditorDialog({
  agent,
  existing,
  onClose,
  onSave,
}: {
  agent: Agent | null;
  existing: Agent[];
  onClose: () => void;
  onSave: (a: Agent) => void;
}) {
  const [draft, setDraft] = useState<Agent | null>(agent);
  useEffect(() => setDraft(agent), [agent]);
  if (!draft) return null;

  const isNew = !existing.some((a) => a.id === draft.id);
  const canSave = draft.name.trim().length > 0;
  const skills = draft.skills ?? [];
  const profile = draft.profile ?? [];
  const mcpServers = draft.mcpServers ?? [];

  const patch = (p: Partial<Agent>) => setDraft({ ...draft, ...p });

  const setSkills = (next: AgentSkill[]) => patch({ skills: next });
  const setProfile = (next: AgentProfileField[]) => patch({ profile: next });
  const setMcp = (next: AgentMcpServer[]) => patch({ mcpServers: next });

  return (
    <Dialog open={!!agent} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-[14px]">
            {isNew ? "New agent" : "Edit agent"}
          </DialogTitle>
        </DialogHeader>
        <div className="-mx-2 max-h-[calc(100vh-14rem)] overflow-y-auto px-2">
          <Tabs defaultValue="basics" className="w-full">
            <TabsList className="w-full">
              <TabsTrigger value="basics">Basics</TabsTrigger>
              <TabsTrigger value="persona">Persona</TabsTrigger>
              <TabsTrigger value="skills">Skills</TabsTrigger>
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="mcp">MCP</TabsTrigger>
            </TabsList>

            <TabsContent value="basics" className="mt-3 flex flex-col gap-3">
              <div className="flex gap-2">
                <div className="flex flex-col gap-1">
                  <Label>Icon</Label>
                  <div className="flex flex-wrap gap-1">
                    {ICON_OPTIONS.map((id) => {
                      const Icon = AGENT_ICONS[id] ?? SparklesIcon;
                      const active = draft.icon === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => patch({ icon: id })}
                          className={cn(
                            "flex size-7 items-center justify-center rounded-md border transition-colors",
                            active
                              ? "border-foreground/40 bg-accent"
                              : "border-border/60 hover:bg-accent/40",
                          )}
                        >
                          <HugeiconsIcon
                            icon={Icon}
                            size={13}
                            strokeWidth={1.75}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-1 flex-col gap-1">
                  <Label>Name</Label>
                  <Input
                    value={draft.name}
                    onChange={(e) => patch({ name: e.target.value })}
                    className="h-8 text-[12px]"
                    placeholder="e.g. Test Engineer"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Label>Description</Label>
                <Input
                  value={draft.description}
                  onChange={(e) => patch({ description: e.target.value })}
                  placeholder="One line — shown in the agent picker"
                  className="h-8 text-[12px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label>Instructions</Label>
                <Textarea
                  value={draft.instructions}
                  onChange={(e) => patch({ instructions: e.target.value })}
                  placeholder="Extra rules appended after persona/soul/responsibilities."
                  className="min-h-36 resize-y text-[12px] leading-relaxed"
                />
              </div>
            </TabsContent>

            <TabsContent value="persona" className="mt-3 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <Label>Persona</Label>
                <Textarea
                  value={draft.persona ?? ""}
                  onChange={(e) => patch({ persona: e.target.value })}
                  placeholder="Identity, voice and tone — e.g. “Direct senior engineer, no filler.”"
                  className="min-h-24 resize-y text-[12px] leading-relaxed"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label>Soul</Label>
                <Textarea
                  value={draft.soul ?? ""}
                  onChange={(e) => patch({ soul: e.target.value })}
                  placeholder="Core values and guiding principles."
                  className="min-h-24 resize-y text-[12px] leading-relaxed"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label>Jobdesk</Label>
                <Textarea
                  value={draft.jobdesk ?? ""}
                  onChange={(e) => patch({ jobdesk: e.target.value })}
                  placeholder="Responsibilities and what this agent is for."
                  className="min-h-24 resize-y text-[12px] leading-relaxed"
                />
              </div>
            </TabsContent>

            <TabsContent value="skills" className="mt-3 flex flex-col gap-2">
              {skills.map((s, i) => (
                <div key={s.id} className="flex items-center gap-1.5">
                  <Input
                    value={s.name}
                    onChange={(e) =>
                      setSkills(
                        skills.map((x, j) =>
                          j === i ? { ...x, name: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Skill name"
                    className="h-8 w-40 text-[12px]"
                  />
                  <Input
                    value={s.description}
                    onChange={(e) =>
                      setSkills(
                        skills.map((x, j) =>
                          j === i ? { ...x, description: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="What it does"
                    className="h-8 flex-1 text-[12px]"
                  />
                  <IconButton
                    title="Remove skill"
                    onClick={() => setSkills(skills.filter((_, j) => j !== i))}
                  />
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-fit gap-1.5 px-2 text-[11px]"
                onClick={() =>
                  setSkills([
                    ...skills,
                    { id: newChildId(), name: "", description: "" },
                  ])
                }
              >
                <HugeiconsIcon icon={Add01Icon} size={12} strokeWidth={1.75} />
                Add skill
              </Button>
            </TabsContent>

            <TabsContent value="profile" className="mt-3 flex flex-col gap-2">
              {profile.map((p, i) => (
                <div key={p.id} className="flex items-center gap-1.5">
                  <Input
                    value={p.key}
                    onChange={(e) =>
                      setProfile(
                        profile.map((x, j) =>
                          j === i ? { ...x, key: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Key (e.g. Role)"
                    className="h-8 w-40 text-[12px]"
                  />
                  <Input
                    value={p.value}
                    onChange={(e) =>
                      setProfile(
                        profile.map((x, j) =>
                          j === i ? { ...x, value: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Value (e.g. Staff engineer)"
                    className="h-8 flex-1 text-[12px]"
                  />
                  <IconButton
                    title="Remove field"
                    onClick={() =>
                      setProfile(profile.filter((_, j) => j !== i))
                    }
                  />
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-fit gap-1.5 px-2 text-[11px]"
                onClick={() =>
                  setProfile([
                    ...profile,
                    { id: newChildId(), key: "", value: "" },
                  ])
                }
              >
                <HugeiconsIcon icon={Add01Icon} size={12} strokeWidth={1.75} />
                Add field
              </Button>
            </TabsContent>

            <TabsContent value="mcp" className="mt-3 flex flex-col gap-2">
              <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                Configure MCP servers per agent. Stored with the agent for now —
                connections are not opened yet.
              </p>
              {mcpServers.map((m, i) => {
                const update = (p: Partial<AgentMcpServer>) =>
                  setMcp(
                    mcpServers.map((x, j) => (j === i ? { ...x, ...p } : x)),
                  );
                return (
                  <div
                    key={m.id}
                    className="flex flex-col gap-2 rounded-lg border border-border/60 bg-card/40 p-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={m.name}
                        onChange={(e) => update({ name: e.target.value })}
                        placeholder="Server name"
                        className="h-8 flex-1 text-[12px]"
                      />
                      <Select
                        value={m.transport}
                        onValueChange={(v) =>
                          update({ transport: v as McpTransport })
                        }
                      >
                        <SelectTrigger className="h-8 w-28 text-[11.5px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="stdio">stdio</SelectItem>
                          <SelectItem value="sse">SSE</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                        <Switch
                          checked={m.enabled}
                          onCheckedChange={(v) => update({ enabled: v })}
                        />
                        On
                      </span>
                      <IconButton
                        title="Remove server"
                        onClick={() =>
                          setMcp(mcpServers.filter((_, j) => j !== i))
                        }
                      />
                    </div>
                    {m.transport === "stdio" ? (
                      <>
                        <Input
                          value={m.command}
                          onChange={(e) => update({ command: e.target.value })}
                          placeholder="command (e.g. npx)"
                          spellCheck={false}
                          className="h-8 font-mono text-[11.5px]"
                        />
                        <Input
                          value={m.args}
                          onChange={(e) => update({ args: e.target.value })}
                          placeholder="args (e.g. -y @modelcontextprotocol/server-filesystem /path)"
                          spellCheck={false}
                          className="h-8 font-mono text-[11.5px]"
                        />
                      </>
                    ) : (
                      <Input
                        value={m.url}
                        onChange={(e) => update({ url: e.target.value })}
                        placeholder="https://example.com/sse"
                        spellCheck={false}
                        className="h-8 font-mono text-[11.5px]"
                      />
                    )}
                    <Textarea
                      value={m.env}
                      onChange={(e) => update({ env: e.target.value })}
                      placeholder={"KEY=VALUE\nANOTHER_KEY=VALUE"}
                      spellCheck={false}
                      className="min-h-12 resize-y font-mono text-[11px] leading-relaxed"
                    />
                  </div>
                );
              })}
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-fit gap-1.5 px-2 text-[11px]"
                onClick={() =>
                  setMcp([
                    ...mcpServers,
                    {
                      id: newChildId(),
                      name: "",
                      transport: "stdio",
                      command: "",
                      args: "",
                      url: "",
                      env: "",
                      enabled: true,
                    },
                  ])
                }
              >
                <HugeiconsIcon icon={Add01Icon} size={12} strokeWidth={1.75} />
                Add MCP server
              </Button>
            </TabsContent>
          </Tabs>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={!canSave} onClick={() => onSave(draft)}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IconButton({
  title,
  onClick,
}: {
  title: string;
  onClick: () => void;
}) {
  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
      onClick={onClick}
      title={title}
    >
      <HugeiconsIcon icon={Delete02Icon} size={12} strokeWidth={1.75} />
    </Button>
  );
}

function SnippetEditorDialog({
  snippet,
  existing,
  onClose,
  onSave,
}: {
  snippet: Snippet | null;
  existing: Snippet[];
  onClose: () => void;
  onSave: (s: Snippet) => void;
}) {
  const [draft, setDraft] = useState<Snippet | null>(snippet);
  useEffect(() => setDraft(snippet), [snippet]);
  if (!draft) return null;

  const handleErr = !draft.handle
    ? "Required."
    : !isValidHandle(draft.handle)
      ? "Lowercase letters, digits, and dashes only."
      : existing.some((s) => s.id !== draft.id && s.handle === draft.handle)
        ? "Already in use."
        : null;
  const canSave =
    !handleErr &&
    draft.name.trim().length > 0 &&
    draft.content.trim().length > 0;

  return (
    <Dialog open={!!snippet} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[14px]">
            {existing.some((s) => s.id === draft.id)
              ? "Edit snippet"
              : "New snippet"}
          </DialogTitle>
        </DialogHeader>
        <div className="-mx-2 max-h-[calc(100vh-14rem)] overflow-y-auto px-2 flex flex-col gap-3">
          <div className="flex gap-2">
            <div className="flex w-32 flex-col gap-1">
              <Label>Handle</Label>
              <div className="relative">
                <span className="absolute top-1/2 left-2 -translate-y-1/2 font-mono text-[11.5px] text-muted-foreground">
                  #
                </span>
                <Input
                  value={draft.handle}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      handle: normalizeHandle(e.target.value),
                    })
                  }
                  placeholder="review"
                  className="h-8 pl-5 font-mono text-[11.5px]"
                />
              </div>
              {handleErr ? (
                <span className="text-[10px] text-destructive">
                  {handleErr}
                </span>
              ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <Label>Name</Label>
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Pre-merge review checklist"
                className="h-8 text-[12px]"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label>Description</Label>
            <Input
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
              placeholder="One line — shown in the # picker"
              className="h-8 text-[12px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label>Content</Label>
            <Textarea
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              placeholder="Inserted into the prompt as a <snippet> block when you use #handle."
              className="min-h-40 resize-y font-mono text-[11.5px] leading-relaxed"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={!canSave} onClick={() => onSave(draft)}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CustomInstructionsBlock({ value }: { value: string }) {
  const [draft, setDraft] = useState(value);
  const hadFirstSync = useRef(false);

  useEffect(() => {
    if (!hadFirstSync.current) {
      hadFirstSync.current = true;
      setDraft(value);
    }
  }, [value]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>Custom instructions</Label>
        {draft && (
          <Button size="xs" onClick={() => void setCustomInstructions(draft)}>
            Save
          </Button>
        )}
      </div>
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="e.g. Always reply in concise bullet points. Prefer pnpm over npm. My machine is an M-series Mac."
        className="min-h-[100px] resize-y bg-card/60 font-sans text-[12px] leading-relaxed border border-border"
      />
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] font-medium tracking-tight text-muted-foreground">
      {children}
    </span>
  );
}
