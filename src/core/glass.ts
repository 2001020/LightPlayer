// Liquid Glass on macOS 26 and later, drawn by the system itself.
//
// WebKit can give an element the system's own glass material
// (`-apple-visual-effect: -apple-system-glass-material`) once the web view
// opted into the system appearance, which the app asks for natively. Whether
// the property exists is settled when a style sheet is read, so the glass
// rules live in their own sheet, added only after the switch is on and the
// property is known. Elsewhere (Windows, older macOS, turned off) the usual
// frosted surfaces stay.

import { create } from "zustand";
import glassCss from "../styles/glass.css?raw";
import { api, isTauri } from "../lib/ipc";
import { useSettings } from "../stores/settings";

export const GLASS_PROPERTY = "-apple-visual-effect";
export const GLASS_MATERIAL = "-apple-system-glass-material";

export type GlassState = "pending" | "native" | "off" | "unavailable";

export const useGlass = create<{ state: GlassState }>(() => ({ state: "pending" }));

let sheet: HTMLStyleElement | null = null;
let switchedOn = false;
let seq = 0;

/** The system's glass is known to this page (only after the native switch). */
export function glassSupported(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports(GLASS_PROPERTY, GLASS_MATERIAL);
}

function removeSheet() {
  sheet?.remove();
  sheet = null;
  delete document.documentElement.dataset.glass;
}

/** Turns the native glass on or off; resolves to the resulting state. */
export async function applyGlass(on: boolean): Promise<GlassState> {
  const n = ++seq;
  const set = (state: GlassState) => {
    if (n === seq) useGlass.setState({ state });
    return state;
  };
  if (!on) {
    removeSheet();
    if (switchedOn) {
      switchedOn = false;
      await api.glassEnable(false).catch(() => false);
    }
    return set(useGlass.getState().state === "unavailable" ? "unavailable" : "off");
  }
  const enabled = await api.glassEnable(true).catch(() => false);
  if (n !== seq) return useGlass.getState().state;
  if (!enabled || !glassSupported()) {
    // Leave the system appearance as it was when the material isn't there.
    if (enabled) await api.glassEnable(false).catch(() => false);
    removeSheet();
    return set("unavailable");
  }
  switchedOn = true;
  if (!sheet) {
    sheet = document.createElement("style");
    sheet.dataset.lp = "liquid-glass";
    sheet.textContent = glassCss;
    document.head.appendChild(sheet);
  }
  document.documentElement.dataset.glass = "native";
  return set("native");
}

/** At launch: follows the "原生 Liquid Glass 效果" setting. */
export function startGlass() {
  if (!isTauri) {
    useGlass.setState({ state: "unavailable" });
    return;
  }
  void applyGlass(useSettings.getState().liquidGlass);
  useSettings.subscribe((s, prev) => {
    if (s.liquidGlass !== prev.liquidGlass) void applyGlass(s.liquidGlass);
  });
}
