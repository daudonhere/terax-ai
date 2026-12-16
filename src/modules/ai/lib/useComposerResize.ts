import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";

export const COMPOSER_MIN_HEIGHT = 44;
export const COMPOSER_DEFAULT_HEIGHT = 92;
/** The input box never grows past this fraction of the viewport height. */
const MAX_RATIO = 0.6;
const WRITE_DEBOUNCE_MS = 200;

export function composerMaxHeight(viewportHeight: number): number {
  return Math.max(COMPOSER_MIN_HEIGHT, Math.round(viewportHeight * MAX_RATIO));
}

export function clampComposerHeight(
  height: number,
  viewportHeight: number,
): number {
  if (!Number.isFinite(height)) return COMPOSER_DEFAULT_HEIGHT;
  return Math.min(
    composerMaxHeight(viewportHeight),
    Math.max(COMPOSER_MIN_HEIGHT, Math.round(height)),
  );
}

function viewportHeight(): number {
  return typeof window === "undefined" ? 900 : window.innerHeight;
}

function readStoredHeight(storageKey: string): number {
  if (typeof window === "undefined") return COMPOSER_DEFAULT_HEIGHT;
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
    return Number.isFinite(parsed)
      ? clampComposerHeight(parsed, viewportHeight())
      : COMPOSER_DEFAULT_HEIGHT;
  } catch {
    return COMPOSER_DEFAULT_HEIGHT;
  }
}

/**
 * Vertical drag-to-resize for the AI composer, persisted to localStorage the
 * same way the sidebar remembers its width. Drag up to grow, down to shrink.
 */
export function useComposerResize(storageKey: string) {
  const [height, setHeight] = useState(() => readStoredHeight(storageKey));
  const [dragging, setDragging] = useState(false);
  const heightRef = useRef(height);
  heightRef.current = height;
  const writeTimer = useRef(0);

  const persist = useCallback(
    (value: number) => {
      if (writeTimer.current) window.clearTimeout(writeTimer.current);
      writeTimer.current = window.setTimeout(() => {
        writeTimer.current = 0;
        try {
          window.localStorage.setItem(storageKey, String(value));
        } catch {
          // storage may fail in private mode
        }
      }, WRITE_DEBOUNCE_MS);
    },
    [storageKey],
  );

  const onHandlePointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      e.preventDefault();
      const startY = e.clientY;
      const startHeight = heightRef.current;
      setDragging(true);

      const onMove = (ev: globalThis.PointerEvent) => {
        const next = clampComposerHeight(
          startHeight + (startY - ev.clientY),
          viewportHeight(),
        );
        heightRef.current = next;
        setHeight(next);
      };
      const onUp = () => {
        setDragging(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        persist(heightRef.current);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [persist],
  );

  const resizeBy = useCallback(
    (delta: number) => {
      const next = clampComposerHeight(
        heightRef.current + delta,
        viewportHeight(),
      );
      heightRef.current = next;
      setHeight(next);
      persist(next);
    },
    [persist],
  );

  useEffect(() => {
    return () => {
      if (writeTimer.current) window.clearTimeout(writeTimer.current);
    };
  }, []);

  return { height, dragging, onHandlePointerDown, resizeBy };
}
