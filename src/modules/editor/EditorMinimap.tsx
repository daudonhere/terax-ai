import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

export type EditorMinimapHandle = {
  /** Redraw now (coalesced to the next frame), optionally invalidating caches. */
  refresh: (options?: { docChanged?: boolean }) => void;
};

type Props = {
  /** CodeMirror view to mirror. Null until the editor finishes mounting. */
  view: EditorView | null;
  /** Active editor theme extension; changing it resamples the token palette. */
  theme: Extension;
};

type Mark = {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  alpha: number;
};

type RawLine = {
  indent: number;
  length: number;
  top: number;
  color: string;
};

type ContentCache = {
  key: string;
  marks: Mark[];
};

const MAX_PALETTE_COLORS = 8;
const MAX_COLUMNS = 120;
const MIN_VIEWPORT_MARK = 10;

/**
 * Right-hand code minimap for the editor.
 *
 * Draws one tiny bar per sampled line, indented and colored from the live
 * editor theme (base text + syntax token colors sampled from the rendered
 * DOM), scaled so the whole document height fits the minimap. A translucent
 * gray block marks the current viewport and can be dragged; clicking elsewhere
 * jumps so the viewport centers on that spot.
 *
 * Rendering is canvas-based and coalesced into a single animation frame so
 * scrolling and typing stay cheap even for large files.
 */
export const EditorMinimap = forwardRef<EditorMinimapHandle, Props>(
  function EditorMinimap({ view, theme }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const viewRef = useRef<EditorView | null>(view);
    const paletteRef = useRef<{ base: string; colors: string[] } | null>(null);
    const contentRef = useRef<ContentCache | null>(null);
    const metricsRef = useRef({
      height: 1,
      scrollHeight: 1,
      clientHeight: 1,
      viewportTop: 0,
      viewportHeight: 0,
    });
    const dragRef = useRef<{ offset: number } | null>(null);
    const dragging = useRef(false);
    const rafRef = useRef(0);

    const draw = useCallback(() => {
      const canvas = canvasRef.current;
      const view = viewRef.current;
      if (!canvas || !view) return;
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (cssW <= 0 || cssH <= 0) return;

      const dpr = window.devicePixelRatio || 1;
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const palette = samplePalette(view, paletteRef);
      const doc = view.state.doc;
      const contentHeight = Math.max(1, view.contentHeight);
      const paletteKey = palette.colors.join("|");
      const cacheKey = `${doc.length}:${doc.lines}:${Math.round(contentHeight)}:${Math.round(cssW)}:${Math.round(cssH)}:${paletteKey}`;

      let cache = contentRef.current;
      if (!cache || cache.key !== cacheKey) {
        cache = {
          key: cacheKey,
          marks: buildMarks(
            view,
            doc,
            contentHeight,
            cssW,
            cssH,
            palette.colors,
          ),
        };
        contentRef.current = cache;
      }

      const dom = view.scrollDOM;
      const scrollHeight = Math.max(1, dom.scrollHeight);
      const clientHeight = Math.max(1, dom.clientHeight);
      const maxScroll = Math.max(0, scrollHeight - clientHeight);
      const scrollTop = Math.max(0, Math.min(dom.scrollTop, maxScroll));

      let viewportHeight = Math.max(
        MIN_VIEWPORT_MARK,
        (clientHeight / scrollHeight) * cssH,
      );
      viewportHeight = Math.min(cssH, viewportHeight);
      const viewportTop = Math.max(
        0,
        Math.min(cssH - viewportHeight, (scrollTop / scrollHeight) * cssH),
      );
      const viewportBottom = viewportTop + viewportHeight;

      metricsRef.current = {
        height: cssH,
        scrollHeight,
        clientHeight,
        viewportTop,
        viewportHeight,
      };

      // Only the lines inside the viewport get their syntax color; everything
      // else stays in the plain theme foreground so the viewport's slice of
      // code is what stands out.
      for (const mark of cache.marks) {
        const inViewport =
          mark.y + mark.h >= viewportTop && mark.y <= viewportBottom;
        ctx.globalAlpha = inViewport ? 0.85 : 0.3;
        ctx.fillStyle = inViewport ? mark.color : palette.base;
        ctx.fillRect(mark.x, mark.y, mark.w, mark.h);
      }
      ctx.globalAlpha = 1;

      // Gray viewport block derived from the theme foreground so it reads on
      // both light and dark editor themes.
      ctx.fillStyle = palette.base;
      ctx.globalAlpha = dragging.current ? 0.24 : 0.13;
      roundedRect(ctx, 1, viewportTop + 0.5, cssW - 2, viewportHeight - 1, 3);
      ctx.fill();
      ctx.globalAlpha = dragging.current ? 0.6 : 0.32;
      ctx.strokeStyle = palette.base;
      ctx.lineWidth = 1;
      roundedRect(ctx, 1, viewportTop + 0.5, cssW - 2, viewportHeight - 1, 3);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }, []);

    const schedule = useCallback(() => {
      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        draw();
      });
    }, [draw]);

    useImperativeHandle(
      ref,
      () => ({
        refresh(options) {
          if (options?.docChanged) contentRef.current = null;
          schedule();
        },
      }),
      [schedule],
    );

    useEffect(() => {
      viewRef.current = view;
      if (!view) return;
      const dom = view.scrollDOM;
      const onScroll = () => schedule();
      dom.addEventListener("scroll", onScroll, { passive: true });
      const observer = new ResizeObserver(() => {
        contentRef.current = null;
        schedule();
      });
      if (canvasRef.current) observer.observe(canvasRef.current);
      schedule();
      return () => {
        dom.removeEventListener("scroll", onScroll);
        observer.disconnect();
        if (viewRef.current === view) viewRef.current = null;
      };
    }, [view, schedule]);

    // A theme swap can keep the same base foreground, so drop both caches
    // whenever the active theme extension changes.
    useEffect(() => {
      void theme;
      paletteRef.current = null;
      contentRef.current = null;
      schedule();
    }, [theme, schedule]);

    useEffect(
      () => () => {
        if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      },
      [],
    );

    const scrollToCanvasY = useCallback(
      (canvasY: number, offset: number) => {
        const view = viewRef.current;
        const canvas = canvasRef.current;
        if (!view || !canvas) return;
        const cssH = canvas.clientHeight;
        if (cssH <= 0) return;
        const dom = view.scrollDOM;
        const maxScroll = Math.max(0, dom.scrollHeight - dom.clientHeight);
        const target =
          ((canvasY - offset) / cssH) * Math.max(1, dom.scrollHeight);
        dom.scrollTop = Math.max(0, Math.min(maxScroll, target));
        schedule();
      },
      [schedule],
    );

    const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const canvas = e.currentTarget;
      const rect = canvas.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const metrics = metricsRef.current;
      const inside =
        y >= metrics.viewportTop &&
        y <= metrics.viewportTop + metrics.viewportHeight;
      const offset = inside
        ? y - metrics.viewportTop
        : metrics.viewportHeight / 2;
      dragRef.current = { offset };
      dragging.current = true;
      canvas.setPointerCapture(e.pointerId);
      if (!inside) scrollToCanvasY(y, offset);
      schedule();
    };

    const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const rect = e.currentTarget.getBoundingClientRect();
      scrollToCanvasY(e.clientY - rect.top, drag.offset);
    };

    const endDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current) return;
      dragRef.current = null;
      dragging.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      schedule();
    };

    return (
      <div
        className="relative h-full min-h-0 w-14 shrink-0 select-none overflow-hidden border-l border-border/40 bg-background/40"
        aria-hidden="true"
      >
        <canvas
          ref={canvasRef}
          className="h-full w-full touch-none cursor-pointer"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
    );
  },
);

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Samples the live theme: base text color plus up to a few distinct token
 * colors from the rendered lines. Resampled only when the base color shifts
 * (theme flip) or when explicitly invalidated.
 */
function samplePalette(
  view: EditorView,
  cacheRef: { current: { base: string; colors: string[] } | null },
): { base: string; colors: string[] } {
  const base = getComputedStyle(view.contentDOM).color || "rgb(128, 128, 128)";
  const cached = cacheRef.current;
  if (cached && cached.base === base) return cached;

  const colors: string[] = [];
  const add = (color: string) => {
    const c = color.trim();
    if (!c || c === "rgba(0, 0, 0, 0)" || c === "transparent") return;
    if (!colors.includes(c)) colors.push(c);
  };
  add(base);
  const spans = view.contentDOM.querySelectorAll(".cm-line span");
  for (let i = 0; i < spans.length && colors.length < MAX_PALETTE_COLORS; i++) {
    add(getComputedStyle(spans[i]).color);
  }
  // Plain files may have no rendered token spans; borrow the app palette so
  // the minimap still reads as themed.
  if (colors.length < 3) {
    const rootStyle = getComputedStyle(view.dom);
    for (const name of ["--primary", "--muted-foreground", "--chart-3"]) {
      const value = rootStyle.getPropertyValue(name).trim();
      if (/^(#|rgb|hsl)/i.test(value)) add(value);
    }
  }
  const palette = { base, colors: colors.slice(0, MAX_PALETTE_COLORS) };
  cacheRef.current = palette;
  return palette;
}

function tokenColor(
  palette: string[],
  lineText: string,
  indent: number,
): string {
  if (palette.length <= 1) return palette[0] ?? "rgb(128, 128, 128)";
  // Hash the first token-ish run so repeated identifiers share a color.
  const body = lineText.slice(indent);
  let hash = 0;
  const end = Math.min(body.length, 16);
  for (let i = 0; i < end; i++) {
    const ch = body.charCodeAt(i);
    if (ch === 32 || ch === 9) break;
    hash = (hash * 31 + ch) | 0;
  }
  return palette[Math.abs(hash) % palette.length] ?? palette[0];
}

function buildMarks(
  view: EditorView,
  doc: EditorView["state"]["doc"],
  contentHeight: number,
  cssW: number,
  cssH: number,
  palette: string[],
): Mark[] {
  const lines = doc.lines;
  if (lines <= 0) return [];
  const maxSamples = Math.min(400, Math.max(40, Math.floor(cssH)));
  const step = Math.max(1, Math.ceil(lines / maxSamples));
  const raw: RawLine[] = [];
  let maxCols = 8;

  for (let n = 1; n <= lines; n += step) {
    const line = doc.line(n);
    const text = line.text;
    let indent = 0;
    let idx = 0;
    while (idx < text.length) {
      const ch = text.charCodeAt(idx);
      if (ch === 32) indent += 1;
      else if (ch === 9) indent += 4;
      else break;
      idx++;
    }
    const body = text.slice(idx).trimEnd();
    if (!body) continue;
    const indentCapped = Math.min(indent, MAX_COLUMNS);
    const length = Math.min(body.length, MAX_COLUMNS - indentCapped);
    if (length <= 0) continue;
    maxCols = Math.max(maxCols, indentCapped + length);
    const top = view.lineBlockAt(line.from).top;
    raw.push({
      indent: indentCapped,
      length,
      top: Math.max(0, Math.min(contentHeight, top)),
      color: tokenColor(palette, text, idx),
    });
  }

  const usableW = Math.max(4, cssW - 8);
  const colW = usableW / maxCols;
  const marks: Mark[] = [];
  for (const item of raw) {
    const x = 4 + item.indent * colW;
    const w = Math.max(1.5, item.length * colW);
    const y = (item.top / contentHeight) * cssH;
    marks.push({
      x,
      y: Math.max(0, Math.min(cssH - 1, y)),
      w: Math.min(w, Math.max(1.5, cssW - 4 - x)),
      h: 1.25,
      color: item.color,
      alpha: 0.5,
    });
  }
  return marks;
}
