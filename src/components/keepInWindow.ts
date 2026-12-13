// Keeps a pop-up inside the window: nudges it with `translate` (which adds
// to any `transform` it already has) and caps its height when it is taller
// than the window.

import { useLayoutEffect, type RefObject } from "react";

export const EDGE = 8;

/** The element's box once open: its opening animation (a slide and a scale)
    is switched off while it is measured. Switching it back on restarts it,
    which is unseen as this runs as the element appears. */
export function settledBox(el: HTMLElement) {
  const animating = (el.getAnimations?.() ?? []).length > 0;
  if (animating) el.style.animation = "none";
  const r = el.getBoundingClientRect();
  if (animating) el.style.animation = "";
  return r;
}

/** How far to move a box so it lies within the window's margin. */
export function nudge(start: number, size: number, room: number, edge = EDGE) {
  if (start + size > room - edge) return Math.max(edge - start, room - edge - size - start);
  if (start < edge) return edge - start;
  return 0;
}

export function keepInWindow(el: HTMLElement) {
  el.style.translate = "";
  el.style.maxHeight = "";
  el.style.overflowY = "";
  if (el.offsetHeight > window.innerHeight - EDGE * 2) {
    el.style.maxHeight = `${window.innerHeight - EDGE * 2}px`;
    el.style.overflowY = "auto";
  }
  const b = settledBox(el);
  const dx = nudge(b.left, b.width, window.innerWidth);
  const dy = nudge(b.top, b.height, window.innerHeight);
  if (dx || dy) el.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`;
}

/** Keeps the element in `ref` inside the window while `active`, as it opens, resizes or the window does. */
export function useKeepInWindow(ref: RefObject<HTMLElement | null>, active: boolean) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const fit = () => keepInWindow(el);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref, active]);
}
