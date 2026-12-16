import type { ComponentProps } from "react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { AiDiffStack, EditorStack, GitDiffStack } from "@/modules/editor";
import { GitHistoryStack } from "@/modules/git-history";
import { MarkdownStack } from "@/modules/markdown";
import { PreviewStack } from "@/modules/preview";
import type { Tab } from "@/modules/tabs";
import { TerminalStack } from "@/modules/terminal";

type TerminalStackProps = ComponentProps<typeof TerminalStack>;
type EditorStackProps = ComponentProps<typeof EditorStack>;
type PreviewStackProps = ComponentProps<typeof PreviewStack>;
type AiDiffStackProps = ComponentProps<typeof AiDiffStack>;
type GitHistoryStackProps = ComponentProps<typeof GitHistoryStack>;

type Props = {
  tabs: Tab[];
  activeId: number;
  activeTab: Tab | undefined;
  /** When set, this tab is shown side by side with the active tab. */
  splitSecondary?: Tab | null;
  registerTerminalHandle: TerminalStackProps["registerHandle"];
  onSearchReady: TerminalStackProps["onSearchReady"];
  onCwd: TerminalStackProps["onCwd"];
  onExit: TerminalStackProps["onExit"];
  onFocusLeaf: TerminalStackProps["onFocusLeaf"];
  registerEditorHandle: EditorStackProps["registerHandle"];
  onEditorDirtyChange: EditorStackProps["onDirtyChange"];
  onEditorCloseTab: EditorStackProps["onCloseTab"];
  registerPreviewHandle: PreviewStackProps["registerHandle"];
  onPreviewUrlChange: PreviewStackProps["onUrlChange"];
  onAiDiffAccept: AiDiffStackProps["onAccept"];
  onAiDiffReject: AiDiffStackProps["onReject"];
  onOpenCommitFile: GitHistoryStackProps["onOpenCommitFile"];
  onGitHistorySearchHandle: GitHistoryStackProps["onSearchHandle"];
  onSetMarkdownView: EditorStackProps["onSetMarkdownView"];
  onOpenFile: (path: string, pin?: boolean, fragment?: string) => void;
  pendingMarkdownFragment?: { path: string; fragment: string } | null;
  onConsumePendingMarkdownFragment?: (path: string, fragment: string) => void;
};

const LAYER = "absolute inset-0";

const SPLIT_RATIO_KEY = "terax.tab-split-ratio";

function readSplitRatio(): number {
  try {
    const raw = window.localStorage.getItem(SPLIT_RATIO_KEY);
    const n = raw ? Number.parseFloat(raw) : Number.NaN;
    if (Number.isFinite(n)) return Math.min(85, Math.max(15, n));
  } catch {
    // storage may fail in private mode
  }
  return 50;
}

/**
 * Stacks every tab-kind surface absolutely on top of each other and toggles
 * visibility off the active tab, so panes keep their mounted state (terminal
 * buffers, editor scroll, ...) when switching tabs.
 *
 * Layers sit flush inside the workspace pane; only the terminal layer is inset,
 * because the terminal draws glyphs right up to its container edge.
 *
 * When `splitSecondary` is set, the active tab and that tab are shown side by
 * side with a draggable divider. Only the secondary's own surface is mounted on
 * the right (its tab id is excluded from the left stack), so nothing mounts
 * twice and the terminal stack stays a single instance.
 */
export function WorkspaceSurface({
  tabs,
  activeId,
  activeTab,
  splitSecondary,
  registerTerminalHandle,
  onSearchReady,
  onCwd,
  onExit,
  onFocusLeaf,
  registerEditorHandle,
  onEditorDirtyChange,
  onEditorCloseTab,
  registerPreviewHandle,
  onPreviewUrlChange,
  onAiDiffAccept,
  onAiDiffReject,
  onOpenCommitFile,
  onGitHistorySearchHandle,
  onSetMarkdownView,
  onOpenFile,
  pendingMarkdownFragment,
  onConsumePendingMarkdownFragment,
}: Props) {
  const ratioTimer = useRef(0);
  const persistRatio = (pct: number) => {
    if (!Number.isFinite(pct) || pct <= 0) return;
    if (ratioTimer.current) window.clearTimeout(ratioTimer.current);
    ratioTimer.current = window.setTimeout(() => {
      ratioTimer.current = 0;
      try {
        window.localStorage.setItem(SPLIT_RATIO_KEY, String(Math.round(pct)));
      } catch {
        // ignore
      }
    }, 200);
  };

  const renderLayers = (
    surfaceTabs: Tab[],
    surfaceActiveId: number,
    surfaceActiveTab: Tab | undefined,
  ) => {
    const kind = surfaceActiveTab?.kind;
    const isTerminalTab = kind === "terminal";
    const isEditorTab = kind === "editor";
    const isPreviewTab = kind === "preview";
    const isMarkdownTab = kind === "markdown";
    const isAiDiffTab = kind === "ai-diff";
    const isGitDiffTab = kind === "git-diff" || kind === "git-commit-file";
    const isGitHistoryTab = kind === "git-history";

    return (
      <div className="relative h-full min-h-0">
        <div
          className={cn(
            LAYER,
            "px-3 pt-2 pb-2",
            !isTerminalTab && "invisible pointer-events-none",
          )}
          aria-hidden={!isTerminalTab}
        >
          <TerminalStack
            tabs={surfaceTabs}
            activeId={surfaceActiveId}
            registerHandle={registerTerminalHandle}
            onSearchReady={onSearchReady}
            onCwd={onCwd}
            onExit={onExit}
            onFocusLeaf={onFocusLeaf}
          />
        </div>
        <div
          className={cn(LAYER, !isEditorTab && "invisible pointer-events-none")}
          aria-hidden={!isEditorTab}
        >
          <EditorStack
            tabs={surfaceTabs}
            activeId={surfaceActiveId}
            registerHandle={registerEditorHandle}
            onDirtyChange={onEditorDirtyChange}
            onCloseTab={onEditorCloseTab}
            onSetMarkdownView={onSetMarkdownView}
          />
        </div>
        <div
          className={cn(
            LAYER,
            !isPreviewTab && "invisible pointer-events-none",
          )}
          aria-hidden={!isPreviewTab}
        >
          <PreviewStack
            tabs={surfaceTabs}
            activeId={surfaceActiveId}
            registerHandle={registerPreviewHandle}
            onUrlChange={onPreviewUrlChange}
          />
        </div>
        <div
          className={cn(
            LAYER,
            !isMarkdownTab && "invisible pointer-events-none",
          )}
          aria-hidden={!isMarkdownTab}
        >
          <MarkdownStack
            tabs={surfaceTabs}
            activeId={surfaceActiveId}
            onSetMarkdownView={onSetMarkdownView}
            onOpenFile={onOpenFile}
            pendingFragment={pendingMarkdownFragment}
            onConsumePendingFragment={onConsumePendingMarkdownFragment}
          />
        </div>
        <div
          className={cn(LAYER, !isAiDiffTab && "invisible pointer-events-none")}
          aria-hidden={!isAiDiffTab}
        >
          <AiDiffStack
            tabs={surfaceTabs}
            activeId={surfaceActiveId}
            onAccept={onAiDiffAccept}
            onReject={onAiDiffReject}
          />
        </div>
        <div
          className={cn(
            LAYER,
            !isGitDiffTab && "invisible pointer-events-none",
          )}
          aria-hidden={!isGitDiffTab}
        >
          <GitDiffStack tabs={surfaceTabs} activeId={surfaceActiveId} />
        </div>
        <div
          className={cn(
            LAYER,
            !isGitHistoryTab && "invisible pointer-events-none",
          )}
          aria-hidden={!isGitHistoryTab}
        >
          <GitHistoryStack
            tabs={surfaceTabs}
            activeId={surfaceActiveId}
            onOpenCommitFile={onOpenCommitFile}
            onSearchHandle={onGitHistorySearchHandle}
          />
        </div>
      </div>
    );
  };

  // Only the secondary tab's own surface is mounted on the right.
  const renderSecondary = (tab: Tab) => {
    switch (tab.kind) {
      case "editor":
        return (
          <EditorStack
            tabs={[tab]}
            activeId={tab.id}
            registerHandle={registerEditorHandle}
            onDirtyChange={onEditorDirtyChange}
            onCloseTab={onEditorCloseTab}
            onSetMarkdownView={onSetMarkdownView}
          />
        );
      case "preview":
        return (
          <PreviewStack
            tabs={[tab]}
            activeId={tab.id}
            registerHandle={registerPreviewHandle}
            onUrlChange={onPreviewUrlChange}
          />
        );
      case "git-history":
        return (
          <GitHistoryStack
            tabs={[tab]}
            activeId={tab.id}
            onOpenCommitFile={onOpenCommitFile}
            onSearchHandle={onGitHistorySearchHandle}
          />
        );
      default:
        return null;
    }
  };

  if (splitSecondary) {
    const primaryTabs = tabs.filter((t) => t.id !== splitSecondary.id);
    return (
      <ResizablePanelGroup
        orientation="horizontal"
        className="terax-split h-full overflow-hidden"
      >
        <ResizablePanel
          defaultSize={`${100 - readSplitRatio()}%`}
          minSize="15%"
        >
          <div className="h-full min-h-0 overflow-hidden">
            {renderLayers(primaryTabs, activeId, activeTab)}
          </div>
        </ResizablePanel>
        {/* A hairline divider: visible enough to read as a boundary, quiet
            enough not to compete with the pane chrome. */}
        <ResizableHandle className="mx-1 w-px rounded-full bg-border/80 transition-colors hover:bg-primary/50 data-[separator=active]:bg-primary/60" />
        <ResizablePanel
          defaultSize={`${readSplitRatio()}%`}
          minSize="15%"
          onResize={(size) => persistRatio(size.asPercentage)}
        >
          <div className="h-full min-h-0 overflow-hidden">
            {renderSecondary(splitSecondary)}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    );
  }

  return renderLayers(tabs, activeId, activeTab);
}
