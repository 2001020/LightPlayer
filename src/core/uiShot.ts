// CI screenshot run (LP_UI_SHOT set): walks through the views worth seeing,
// one every few seconds, logging each so the workflow knows when to capture.
// Nothing happens in normal use.

import { api } from "../lib/ipc";
import { useSettings, type ThemeMode } from "../stores/settings";
import { useUI } from "../stores/player";
import { glassSupported, useGlass } from "./glass";
import { openMenuAt, sep } from "../components/ContextMenu";
import { useLibrary } from "../stores/library";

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

/** Presses the rail's selection and drags it two icons down, holding it there. */
function startRailDrag() {
  const btn = document.querySelector(".rail-nav .rail-btn.on");
  if (!btn) return;
  const r = btn.getBoundingClientRect();
  const at = (type: string, y: number) =>
    btn.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "mouse", button: 0, isPrimary: true, clientX: r.left + r.width / 2, clientY: y }));
  at("pointerdown", r.top + r.height / 2);
  for (let i = 1; i <= 8; i++) at("pointermove", r.top + r.height / 2 + i * 10);
}

function endRailDrag() {
  document.querySelector(".rail-nav")?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7, pointerType: "mouse", button: 0, isPrimary: true }));
}

export async function runUiShot() {
  const mode = await api.uiShot().catch(() => null);
  if (!mode) return;
  for (let i = 0; i < 80 && useGlass.getState().state === "pending"; i++) await sleep(100);
  log(`glass state=${useGlass.getState().state} supports=${glassSupported()}`);
  log(`agent ${navigator.userAgent}`);
  log(`clear glass supports=${CSS.supports("-apple-visual-effect", "-apple-system-glass-material-clear")}`);
  const set = useSettings.getState().set;
  set({ netease: { ...useSettings.getState().netease, enabled: true }, sidebarCollapsed: false });
  const pass = (theme: ThemeMode): [string, () => void][] => [
    [`${theme}-library`, () => (useUI.setState({ page: "library", overlay: null }), useLibrary.setState({ nav: { view: "songs" } }), set({ theme, sidebarCollapsed: false }))],
    [`${theme}-menu`, showMenu],
    [`${theme}-popover`, showPopover],
    [`${theme}-rail`, () => (closePopups(), set({ sidebarCollapsed: true }))],
    [`${theme}-rail-drag`, startRailDrag],
    [`${theme}-settings-appearance`, () => (endRailDrag(), useUI.setState({ overlay: "settings", settingsTab: "appearance" }))],
    [`${theme}-settings-playback`, () => useUI.setState({ settingsTab: "playback" })],
  ];
  for (const [name, show] of [...pass("light"), ...pass("summer"), ...pass("dark")]) {
    show();
    await sleep(SETTLE_MS);
    for (const sel of [".ctx-menu", ".popover", ".transport::before", ".lib-main", ".rail-lens", ".lib-side .lib-link.on", ".lib-side", ".rail-pill", ".title-tools", ".dialog .seg", ".dialog .btn", ".dialog .switch", ".dialog select"]) {
      if (document.querySelector(sel.split("::")[0])) log(`  ${probe(sel)}`);
    }
    const bar = document.querySelector(".transport")?.getBoundingClientRect();
    if (bar) log(`  transport bottom=${Math.round(bar.bottom)} window=${innerHeight}`);
    log(`view ${name}`);
    await sleep(HOLD_MS);
  }
  log("done");
}
