// CI screenshot run (LP_UI_SHOT set): walks through the views worth seeing,
// one every few seconds, logging each so the workflow knows when to capture.
// Nothing happens in normal use.

import { api } from "../lib/ipc";
import { useSettings, type ThemeMode } from "../stores/settings";
import { useUI } from "../stores/player";
import { glassSupported, useGlass } from "./glass";
import { openMenuAt, sep } from "../components/ContextMenu";
import { useLibrary } from "../stores/library";
import { nativeRailAvailable, railDebug } from "./nativeRail";

const HOLD_MS = 5000;
const SETTLE_MS = 1500;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (line: string) => void api.uiLog(line).catch(() => {});

/** What the glass rules did to an element: its visual effect, background and radius. */
function probe(selector: string): string {
  const [sel, pseudo] = selector.split("::");
  const el = document.querySelector(sel);
  if (!el) return `${selector}: absent`;
  const cs = getComputedStyle(el, pseudo ? `::${pseudo}` : null);
  return `${selector}: effect=${cs.getPropertyValue("-apple-visual-effect") || "none"} bg=${cs.backgroundColor} radius=${cs.borderRadius}`;
}

/** A menu like the library's, with its submenu open. */
function showMenu() {
  openMenuAt(window.innerWidth / 2 - 120, 140, [
    { label: "播放", icon: "play" },
    { label: "添加到歌单", icon: "plus", children: [{ label: "新建歌单…", icon: "plus" }, sep, { label: "收藏", raw: true }] },
    sep,
    { label: "刷新歌单", icon: "folder" },
    { label: "删除", icon: "trash", danger: true },
  ]);
  setTimeout(() => {
    const sub = [...document.querySelectorAll(".ctx-menu .item")].find((el) => el.textContent?.includes("添加到歌单"));
    sub?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  }, 300);
}

/** Closes the menu, then opens the first pop-over in the transport bar. */
function showPopover() {
  closePopups();
  (document.querySelector(".transport .popover-wrap > button") as HTMLElement | null)?.click();
}

function closePopups() {
  document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
}

/**
 * Presses the rail's selection and drags it to halfway between the next two
 * icons, holding it there.
 */
function startRailDrag() {
  const pill = document.querySelector(".rail-nav.native");
  if (pill) {
    // The native pill: hold its lens halfway between the second and third items.
    const p = pill.getBoundingClientRect();
    const [, b1, b2] = [...pill.querySelectorAll(".rail-btn")].map((b) => b.getBoundingClientRect());
    if (b2) railDebug.hold = (b1.top + b1.height / 2 + b2.top + b2.height / 2) / 2 - p.top;
    railDebug.variant = "clear";
    return;
  }
  const btns = [...document.querySelectorAll(".rail-nav .rail-btn")];
  const btn = document.querySelector(".rail-nav .rail-btn.on");
  if (!btn || btns.length < 3) return;
  const r = btn.getBoundingClientRect();
  const pitch = btns[1].getBoundingClientRect().top - btns[0].getBoundingClientRect().top;
  const at = (type: string, y: number) =>
    btn.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "mouse", button: 0, isPrimary: true, clientX: r.left + r.width / 2, clientY: y }));
  const y0 = r.top + r.height / 2;
  at("pointerdown", y0);
  for (let i = 1; i <= 12; i++) at("pointermove", y0 + (pitch * 1.5 * i) / 12);
}

/** The held lens with the regular glass in place of the clear one, to compare. */
function railLensRegular(on: boolean) {
  if (railDebug.hold !== undefined) {
    railDebug.variant = on ? "regular" : "clear";
    return;
  }
  const lens = document.querySelector(".rail-lens") as HTMLElement | null;
  if (!lens) return;
  if (on) lens.style.setProperty("-apple-visual-effect", "-apple-system-glass-material");
  else lens.style.removeProperty("-apple-visual-effect");
}

function endRailDrag() {
  railLensRegular(false);
  railDebug.hold = undefined;
  railDebug.variant = undefined;
  document.querySelector(".rail-nav")?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7, pointerType: "mouse", button: 0, isPrimary: true }));
}

/**
 * Makes the controls draw well outside their panels (a huge glow under the
 * play button, a title-bar button and a sidebar link pushed out), as hover
 * effects and animations do. The glass must not move: compare with the view before.
 */
function stressPanels(on: boolean) {
  const style = (sel: string, css: Partial<CSSStyleDeclaration>) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (el) for (const [k, v] of Object.entries(css)) (el.style as unknown as Record<string, string>)[k] = on ? (v as string) : "";
  };
  style(".transport .play-btn", { boxShadow: "0 40px 60px 20px rgba(0, 0, 0, 0.45)", transform: "scale(1.2)" });
  style(".title-tools .icon-btn", { boxShadow: "0 30px 40px 10px rgba(0, 0, 0, 0.4)", transform: "translateY(10px)" });
  style(".lib-side .lib-link", { boxShadow: "-30px 0 40px 10px rgba(0, 0, 0, 0.4)", transform: "translateX(-14px)" });
}

const PROBES = [
  ".ctx-menu",
  ".popover",
  ".transport::before",
  ".lib-main",
  ".rail-lens",
  ".rail-fill",
  ".lib-side .lib-link.on",
  ".lib-side::before",
  ".rail-pill::before",
  ".title-tools::before",
  ".lib-main .btn.primary::before",
  ".lib-main .btn.primary::after",
  ".lib-main .btn:not(.primary)",
  ".btn.primary.large::after",
  ".btn.large:not(.primary)",
  ".back-btn",
  ".dialog .seg",
  ".dialog .btn",
  ".dialog .switch",
  ".dialog select",
];

export async function runUiShot() {
  const mode = await api.uiShot().catch(() => null);
  if (!mode) return;
  for (let i = 0; i < 80 && useGlass.getState().state === "pending"; i++) await sleep(100);
  log(`glass state=${useGlass.getState().state} supports=${glassSupported()}`);
  log(`agent ${navigator.userAgent}`);
  log(`clear glass supports=${CSS.supports("-apple-visual-effect", "-apple-system-glass-material-clear")}`);
  log(`native rail available=${await nativeRailAvailable()}`);
  const set = useSettings.getState().set;
  set({ netease: { ...useSettings.getState().netease, enabled: true }, sidebarCollapsed: false });
  const pass = (theme: ThemeMode): [string, () => void][] => [
    [`${theme}-library`, () => (useUI.setState({ page: "library", overlay: null }), useLibrary.setState({ nav: { view: "songs" } }), set({ theme, sidebarCollapsed: false }))],
    [`${theme}-stress`, () => stressPanels(true)],
    [`${theme}-menu`, () => (stressPanels(false), showMenu())],
    [`${theme}-popover`, showPopover],
    [`${theme}-rail`, () => (closePopups(), set({ sidebarCollapsed: true }))],
    [`${theme}-rail-drag`, startRailDrag],
    [`${theme}-rail-drag-regular`, () => railLensRegular(true)],
    [`${theme}-rail-drag-container`, () => void (railDebug.variant = railDebug.hold !== undefined ? "container" : undefined)],
    [`${theme}-settings-appearance`, () => (endRailDrag(), useUI.setState({ overlay: "settings", settingsTab: "appearance" }))],
    [`${theme}-settings-playback`, () => useUI.setState({ settingsTab: "playback" })],
    [`${theme}-player`, () => useUI.setState({ overlay: null, page: "player" })],
  ];
  for (const [name, show] of [...pass("light"), ...pass("summer"), ...pass("dark")]) {
    show();
    await sleep(SETTLE_MS);
    for (const sel of PROBES) {
      if (document.querySelector(sel.split("::")[0])) log(`  ${probe(sel)}`);
    }
    const lens = document.querySelector(".rail-lens") as HTMLElement | null;
    const nativePill = document.querySelector(".rail-nav.native");
    if (nativePill) log(`  native rail on hold=${railDebug.hold ?? "-"} variant=${railDebug.variant ?? "-"}`);
    if (lens) log(`  rail lens at=${(lens.parentElement as HTMLElement).style.transform} opacity=${getComputedStyle(lens).opacity}`);
    const bar = document.querySelector(".transport")?.getBoundingClientRect();
    if (bar) log(`  transport bottom=${Math.round(bar.bottom)} window=${innerHeight}`);
    log(`view ${name}`);
    await sleep(HOLD_MS);
  }
  log("done");
}
