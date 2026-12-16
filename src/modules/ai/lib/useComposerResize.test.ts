import { describe, expect, it } from "vitest";
import {
  clampComposerHeight,
  COMPOSER_DEFAULT_HEIGHT,
  COMPOSER_MIN_HEIGHT,
  composerMaxHeight,
} from "./useComposerResize";

describe("clampComposerHeight", () => {
  it("clamps below the minimum", () => {
    expect(clampComposerHeight(10, 1000)).toBe(COMPOSER_MIN_HEIGHT);
  });

  it("clamps above the max ratio of the viewport", () => {
    expect(clampComposerHeight(10_000, 1000)).toBe(composerMaxHeight(1000));
  });

  it("rounds fractional heights", () => {
    expect(clampComposerHeight(120.6, 1000)).toBe(121);
  });

  it("falls back to the default for non-finite input", () => {
    expect(clampComposerHeight(Number.NaN, 1000)).toBe(COMPOSER_DEFAULT_HEIGHT);
  });

  it("keeps the max at least the minimum on tiny viewports", () => {
    expect(composerMaxHeight(10)).toBe(COMPOSER_MIN_HEIGHT);
  });
});
