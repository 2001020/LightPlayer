import { useEffect, useMemo, useState } from "react";
import { WeatherSky } from "./components/WeatherSky";
import { SeasonSky } from "./components/SeasonSky";
import { activeSeason, SEASON_ACCENT, seasonIsDark, type Season } from "./core/season";
import { fallbackScene, previewScene, sceneOf, type Scene } from "./core/weather/scene";
import { useWeather } from "./stores/weather";
import * as C from "./core/controller";
import { engine } from "./core/player/engine";
import { accentPalette } from "./lib/color";
import { isCloudPath, localFileUrl } from "./lib/ipc";
import { toast, usePlayer, useUI } from "./stores/player";
import { setSafeMode, usePlugins } from "./stores/plugins";
import { clampLyricSize, useSettings } from "./stores/settings";
import { lastFullscreenToggle, toggleFullscreen } from "./components/TransportBar";
import { toggleComments } from "./components/CommentsPanel";
import { HappyEndingBackground, useHappyEnding } from "./components/egg/HappyEnding";
import { isWindows } from "./lib/platform";

/** Cherry pink, from the Happy ending egg's artwork. */
const EGG_ACCENT = "#e86b9a";

function useSystemDark() {
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const h = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return dark;
}

/** Applies light/dark mode and the accent palette as CSS variables. */
export function useTheme() {
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const dynamic = useSettings((s) => s.dynamicAccent);
  const dynamicColor = useUI((s) => s.dynamicAccent);
  const timeAccent = useTimeAccent();
  const systemDark = useSystemDark();
  const egg = useHappyEnding();
  const season = useSeason();
  // The weather theme uses white text on the sky, like the iOS Weather app.
  // The Happy ending egg is a bright, sunny day in every theme.
  // Of the seasons, only winter (a snowy night) is dark.
  const dark = !egg && (season ? seasonIsDark(season) : theme === "dark" || theme === "weather" || (theme === "system" && systemDark));
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? "dark" : "light";
    const p = accentPalette(egg ? EGG_ACCENT : dynamic && dynamicColor ? dynamicColor : timeAccent ?? (season ? SEASON_ACCENT[season] : accent), dark);
    root.style.setProperty("--accent", p.accent);
    root.style.setProperty("--accent-hover", p.hover);
    root.style.setProperty("--accent-text", p.text);
    root.style.setProperty("--accent-strong", p.strong);
    root.style.setProperty("--accent-soft", p.soft);
    root.style.setProperty("--on-accent", p.onAccent);
  }, [dark, accent, dynamic, dynamicColor, timeAccent, egg, season]);
  return dark;
}

/** The season the theme shows (null in other themes); the automatic one follows the calendar. */
export function useSeason(): Season | null {
  const theme = useSettings((s) => s.theme);
  const southern = useSettings((s) => s.season.southern);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (theme !== "season") return;
    const t = window.setInterval(() => setTick((x) => x + 1), 60 * 60 * 1000);
    return () => clearInterval(t);
  }, [theme]);
  return useMemo(() => {
    void tick;
    return activeSeason(theme, new Date(), southern);
  }, [theme, southern, tick]);
}

function SeasonBackground({ season }: { season: Season }) {
  const motion = useSettings((s) => s.season.motion);
  const fullscreen = useUI((s) => s.fullscreen);
  const video = usePlayer((s) => s.media?.kind === "video");
  return (
    <>
      <div className="bg-layer" />
      <SeasonSky season={season} motion={motion} paused={fullscreen && video} />
    </>
  );
}

/** In the weather theme, the accent colour of the time of day (when that option is on). */
function useTimeAccent(): string | null {
  const on = useSettings((s) => s.theme === "weather" && s.weather.timeAccent);
  const scene = useWeatherScene();
  return on ? scene.time.look.accent : null;
}

/** The weather scene to show: a preview, the latest report, or the clock. */
export function useWeatherScene(): Scene {
  const report = useWeather((s) => s.report);
  const preview = useWeather((s) => s.preview);
  // Re-evaluate the time of day every minute: the sky, sun and moon move with the clock.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 60 * 1000);
    return () => clearInterval(t);
  }, []);
  return useMemo(() => {
    void tick;
    return (preview && previewScene(preview)) || (report ? sceneOf(report) : fallbackScene());
  }, [report, preview, tick]);
}

function WeatherBackground() {
  const scene = useWeatherScene();
  const motion = useSettings((s) => s.weather.motion);
  const fullscreen = useUI((s) => s.fullscreen);
  const video = usePlayer((s) => s.media?.kind === "video");
  const immersive = fullscreen && video;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.bg = "weather";
    root.dataset.sky = scene.kind;
    root.dataset.phase = scene.phase;
    root.dataset.time = scene.time.phase;
    return () => {
      delete root.dataset.bg;
      delete root.dataset.sky;
      delete root.dataset.phase;
      delete root.dataset.time;
    };
  }, [scene.kind, scene.phase, scene.time.phase]);
  return (
    <>
      <div className="bg-layer" />
      <WeatherSky scene={scene} motion={motion} paused={immersive} />
    </>
  );
}

export function Background() {
  const theme = useSettings((s) => s.theme);
  const egg = useHappyEnding();
  const season = useSeason();
  if (egg) return <HappyEndingBackground />;
  if (theme === "weather") return <WeatherBackground />;
  if (season) return <SeasonBackground season={season} />;
  return <PictureBackground />;
}

function PictureBackground() {
  const bg = useSettings((s) => s.background);
  const coverBg = useSettings((s) => s.coverBackground);
  const cover = usePlayer((s) => (s.media?.kind === "audio" ? s.media.meta?.cover ?? null : null));
  const page = useUI((s) => s.page);
  const [custom, setCustom] = useState<string | null>(null);
  useEffect(() => {
    if (bg.path) localFileUrl(bg.path).then(setCustom);
    else setCustom(null);
  }, [bg.path]);

  const image = custom ?? (coverBg ? cover : null);
  const isCover = !custom && !!image;
  const blur = isCover ? Math.max(40, bg.blur * 2) : bg.blur;
  const dim = isCover ? Math.max(page === "lyrics" ? 0.55 : 0.45, bg.dim) : bg.dim;
  // Lets the stylesheet raise text contrast while a picture sits behind the UI.
  useEffect(() => {
    const root = document.documentElement;
    if (image) root.dataset.bg = "image";
    else delete root.dataset.bg;
  }, [image]);
  return (
    <>
      <div className="bg-layer" />
      {image && (
        <>
          <div
            className="bg-image"
            style={{
              backgroundImage: `url("${image}")`,
              backgroundSize: bg.fit === "tile" && !isCover ? "auto" : bg.fit === "contain" && !isCover ? "contain" : "cover",
              backgroundRepeat: bg.fit === "tile" && !isCover ? "repeat" : "no-repeat",
              filter: `blur(${blur}px) saturate(${isCover ? 1.3 : 1})`,
              opacity: isCover && page !== "lyrics" ? 0.55 : 1,
            }}
          />
          <div className="bg-dim" style={{ background: `color-mix(in srgb, var(--bg) ${Math.round(dim * 100)}%, transparent)` }} />
        </>
      )}
    </>
  );
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
}

/**
 * WebView2 keeps some browser shortcuts (reload, print, find, view source,
 * developer tools); none of them makes sense in the app.
 */
function blocksBrowserKey(e: KeyboardEvent, mod: boolean): boolean {
  if (!isWindows) return false;
  const k = e.key.toLowerCase();
  if (e.key === "F5" || e.key === "F7" || e.key === "F12") return true;
  if (!mod || e.altKey) return false;
  if (e.shiftKey) return k === "i" || k === "j" || k === "c" || k === "r";
  return k === "r" || k === "p" || k === "f" || k === "g" || k === "u" || k === "j" || k === "s" || k === "h";
}

/** Global keyboard shortcuts (disabled while the lyrics editor is open). */
export function useKeyboard() {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const ui = useUI.getState();
      const s = useSettings.getState();
      const media = usePlayer.getState().media;
      const mod = e.metaKey || e.ctrlKey;
      if (blocksBrowserKey(e, mod)) {
        e.preventDefault();
        return;
      }
      if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        void C.openWithDialog();
        return;
      }
      if (mod && e.key.toLowerCase() === "l") {
        e.preventDefault();
        if (!ui.fullscreen) useUI.setState({ page: ui.page === "library" ? "player" : "library", overlay: null });
        return;
      }
      if (mod && e.altKey && !e.shiftKey && e.code === "KeyS") {
        e.preventDefault();
        if (ui.page === "library" && !ui.overlay) s.set({ sidebarCollapsed: !s.sidebarCollapsed });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        C.setPrivateMode(!s.privateMode);
        return;
      }
      // Safe mode: every plugin off for this run, in case one broke the UI.
      if (mod && e.altKey && e.shiftKey && e.code === "KeyP") {
        e.preventDefault();
        const on = !usePlugins.getState().safeMode;
        setSafeMode(on);
        toast(on ? "插件安全模式：已临时停用所有插件（再按一次恢复）" : "已退出插件安全模式", "info", 5000);
        return;
      }
      if (mod && e.key === ",") {
        e.preventDefault();
        useUI.setState({ overlay: "settings" });
        return;
      }
      if (ui.overlay === "editor" || isTyping(e)) return;
      if (ui.overlay && e.key !== " ") return;
      const k = e.key;
      let handled = true;
      if (k === " ") {
        (document.activeElement as HTMLElement | null)?.blur?.();
        C.toggle();
      }
      else if (k === "ArrowLeft" && mod) void C.prev();
      else if (k === "ArrowRight" && mod) void C.next();
      else if (k === "ArrowLeft") C.seekBy(e.shiftKey ? -s.jumpStep : -s.seekStep);
      else if (k === "ArrowRight") C.seekBy(e.shiftKey ? s.jumpStep : s.seekStep);
      else if (k === "ArrowUp") C.setVolume(s.volume + 0.05);
      else if (k === "ArrowDown") C.setVolume(s.volume - 0.05);
      else if (k === "j" || k === "J") C.seekBy(-s.jumpStep);
      else if (k === "l" || k === "L") C.seekBy(s.jumpStep);
      else if (k === "m" || k === "M") C.toggleMute();
      else if ((k === "i" || k === "I") && media?.kind === "video") useUI.setState({ overlay: "videoInfo" });
      else if ((k === "f" || k === "F") && media?.kind === "video") void toggleFullscreen();
      else if ((k === "s" || k === "S") && media?.kind === "video") void C.screenshot();
      else if ((k === "y" || k === "Y") && media?.kind === "audio") useUI.setState({ page: ui.page === "lyrics" ? "player" : "lyrics" });
      else if ((k === "e" || k === "E") && media?.kind === "audio") useUI.setState({ overlay: "editor" });
      else if (k === "a" || k === "A") media && C.cycleAbLoop();
      else if ((k === "c" || k === "C") && isCloudPath(media?.path)) toggleComments();
      else if (k === "Escape" && ui.commentsOpen && !ui.fullscreen && !document.querySelector(".popover")) toggleComments(false);
      else if (k === ",") C.stepFrame(-1);
      else if (k === ".") C.stepFrame(1);
      else if (k === "[") C.setRate(Math.max(0.25, Math.round((s.rate - 0.25) * 100) / 100));
      else if (k === "]") C.setRate(Math.min(4, Math.round((s.rate + 0.25) * 100) / 100));
      else if (k === "Escape" && ui.fullscreen && !document.querySelector(".popover")) void toggleFullscreen(false);
      else if (mod && (k === "=" || k === "+") && ui.page === "lyrics") s.set({ lyricFontSize: clampLyricSize(s.lyricFontSize + 2) });
      else if (mod && k === "-" && ui.page === "lyrics") s.set({ lyricFontSize: clampLyricSize(s.lyricFontSize - 2) });
      else if (mod && k === "0" && ui.page === "lyrics") s.set({ lyricFontSize: 22 });
      else handled = false;
      if (handled) e.preventDefault();
    };
    // Clicking a button must not leave it focused, otherwise Space would both
    // toggle playback and re-activate the button.
    const noFocus = (e: MouseEvent) => {
      const b = (e.target as HTMLElement | null)?.closest("button");
      if (b && !b.closest(".dialog")) e.preventDefault();
    };
    window.addEventListener("keydown", h);
    window.addEventListener("mousedown", noFocus);
    return () => {
      window.removeEventListener("keydown", h);
      window.removeEventListener("mousedown", noFocus);
    };
  }, []);
}

/** Hides controls in fullscreen video after a short idle period. */
export function useIdle(active: boolean, ms = 2500) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!active) {
      setIdle(false);
      return;
    }
    let hovering = false;
    // Stay visible while paused, while the pointer is over the controls or
    // while one of their menus is open.
    const check = () => setIdle(!engine.paused && !hovering && !document.querySelector(".transport .popover"));
    let t = window.setTimeout(check, ms);
    const wake = (e: Event) => {
      const el = e.target as HTMLElement | null;
      hovering = !!el?.closest?.(".transport, .immersive-top");
      setIdle(false);
      clearTimeout(t);
      t = window.setTimeout(check, ms);
    };
    const opts = { passive: true } as const;
    window.addEventListener("mousemove", wake, opts);
    window.addEventListener("pointerdown", wake, opts);
    window.addEventListener("keydown", wake);
    window.addEventListener("wheel", wake, opts);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("wheel", wake);
    };
  }, [active, ms]);
  return idle;
}

/**
 * Keeps `useUI.fullscreen` in sync with the real window state, which can also
 * change through the green traffic light, ⌃⌘F or the system Esc handling.
 */
export function useFullscreenSync() {
  useEffect(() => {
    let disposed = false;
    let timer = 0;
    const sync = async () => {
      const settle = lastFullscreenToggle + 1200 - Date.now();
      if (settle > 0) {
        clearTimeout(timer);
        timer = window.setTimeout(() => void sync(), settle);
        return;
      }
      try {
        const { isTauri } = await import("./lib/ipc");
        let fs: boolean;
        if (isTauri) {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          fs = await getCurrentWindow().isFullscreen();
        } else {
          fs = !!document.fullscreenElement;
        }
        if (!disposed && fs !== useUI.getState().fullscreen) useUI.setState({ fullscreen: fs });
      } catch {
        /* ignore */
      }
    };
    // Window animations take a moment; check once they have settled.
    const onResize = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => void sync(), 250);
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onResize);
    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("fullscreenchange", onResize);
    };
  }, []);
}
