// macOS 26: the folded sidebar's views drawn natively (src-tauri/native/Rail.swift).
//
// WebKit's glass covers page content but cannot bend it, so the lens of the
// system's tab bars is only had in a native control. With Liquid Glass on,
// the page's pill stays where it is (and keeps the keyboard), invisible, and
// a SwiftUI pill is laid over it: each frame the page sends where its pill
// is, what is open and the colours, whenever any of it changed. A choice
// made on the native pill comes back as the `native-rail` event. Whenever
// something of the page's covers the rail (a menu, a pop-over, a dialog, a
// file dragged in) or the pill is scrolled partly out of view, the native
// pill steps aside and the page's own shows.

import { useEffect, useRef, type RefObject } from "react";
import { api, on } from "../lib/ipc";
import { useGlass } from "./glass";

export type NativeRailItem = { symbol: string; label: string };

/** CI screenshots: hold the native lens at a point, and pick its glass. */
export const railDebug: { hold?: number; variant?: string } = {};

/** The page's things that would sit over the rail. */
const COVERS = ".ctx-menu, .popover, .overlay, .drop-hint";

let available: Promise<boolean> | null = null;
export const nativeRailAvailable = () => (available ??= api.nativeRailAvailable().catch(() => false));

/** A computed colour as sRGB 0..1 components (rgb(), rgba() or color(srgb ...)). */
export function rgbOf(color: string): number[] {
  const srgb = color.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?/);
  if (srgb) return srgb.slice(1).filter((x) => x !== undefined).map(Number);
  const m = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/);
  if (!m) return [0, 0, 0];
  const [r, g, b] = m.slice(1, 4).map((x) => Number(x) / 255);
  return m[4] !== undefined ? [r, g, b, Number(m[4])] : [r, g, b];
}

const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Lays the native pill over `pill` while Liquid Glass is on and the system
 * has it; `select` gets the index of an item chosen on it.
 */
export function useNativeRail(pill: RefObject<HTMLElement | null>, items: NativeRailItem[], active: number, select: (i: number) => void) {
  const glass = useGlass((s) => s.state);
  const live = useRef({ items, active, select });
  live.current = { items, active, select };

  useEffect(() => {
    if (glass !== "native") return;
    const el = pill.current;
    if (!el) return;
    let stop = false;
    let raf = 0;
    let sent = "";
    let last: Record<string, unknown> | null = null;
    let unlisten: (() => void) | null = null;
    const accent = document.createElement("span");
    const text = document.createElement("span");
    accent.style.cssText = "position:absolute;visibility:hidden;color:var(--accent-text)";
    text.style.cssText = "position:absolute;visibility:hidden;color:var(--text)";

    const send = (state: Record<string, unknown>) => {
      const json = JSON.stringify(state);
      if (json === sent) return;
      sent = json;
      void api.nativeRailUpdate(json).catch(() => {});
    };
    const tick = () => {
      if (stop) return;
      const btns = el.querySelectorAll<HTMLElement>(".rail-btn");
      const r = el.getBoundingClientRect();
      const rail = el.closest(".lib-rail")?.getBoundingClientRect();
      if (btns.length && r.width > 0) {
        const b0 = btns[0].getBoundingClientRect();
        const b1 = btns[1]?.getBoundingClientRect();
        const inView = !!rail && r.top >= rail.top - 0.5 && r.bottom <= rail.bottom + 0.5;
        const visible = el.isConnected && inView && !document.querySelector(COVERS);
        const fg = rgbOf(getComputedStyle(text).color);
        last = {
          visible,
          x: r.left,
          y: r.top,
          w: r.width,
          h: r.height,
          item: b0.height,
          gap: b1 ? b1.top - b0.bottom : 2,
          pad: b0.top - r.top,
          radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || r.width / 2,
          items: live.current.items,
          active: live.current.active,
          dark: luminance(fg) > 0.5,
          accent: rgbOf(getComputedStyle(accent).color),
          text: fg,
          hold: railDebug.hold ?? null,
          variant: railDebug.variant ?? null,
        };
        send(last);
        el.classList.toggle("native", visible);
      }
      raf = requestAnimationFrame(tick);
    };

    void (async () => {
      if (!(await nativeRailAvailable()) || stop) return;
      const off = await on<number>("native-rail", (i) => live.current.select(i));
      if (stop) return off();
      unlisten = off;
      document.body.append(accent, text);
      tick();
    })();

    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      unlisten?.();
      accent.remove();
      text.remove();
      el.classList.remove("native");
      if (last) send({ ...last, visible: false, hold: null });
    };
  }, [glass, pill]);
}
