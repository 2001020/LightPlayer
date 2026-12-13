import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { PlayMode } from "../core/playlist/queue";
import { isLangSetting, type LangSetting } from "../i18n";

export type ThemeMode = "system" | "light" | "dark" | "weather" | "season" | "spring" | "summer" | "autumn" | "winter";
const THEMES: ThemeMode[] = ["system", "light", "dark", "weather", "season", "spring", "summer", "autumn", "winter"];

export interface SeasonSettings {
  /** The automatic season theme goes by the southern hemisphere's calendar. */
  southern: boolean;
  /** Falling petals, leaves and snow. */
  motion: boolean;
}

export interface DesktopLyricsSettings {
  /** The floating, always-on-top lyrics window is shown. */
  enabled: boolean;
  color: string;
}

export interface WeatherSettings {
  /** "auto": the system location service (or the network as a fallback). */
  source: "auto" | "city";
  city: { name: string; lat: number; lon: number } | null;
  /** Animated rain, snow, clouds and lightning. */
  motion: boolean;
  /** The accent colour follows the time of day. */
  timeAccent: boolean;
}

export interface AsrSettings {
  model: string;
  language: string;
  mirror: "huggingface" | "hf-mirror";
  vocalFocus: boolean;
  simplified: boolean;
  useVad: boolean;
  wordTimestamps: boolean;
}

export interface UpdateSettings {
  /** Check GitHub at launch and every 12 hours. */
  auto: boolean;
  /** Offer pre-releases; null: when this build is one. */
  prerelease: boolean | null;
  /** A version the user chose to skip. */
  skip: string | null;
  /** Where update files come from: "auto" (GitHub and its mirrors together), "github" or a mirror's host. */
  source: string;
}

export interface BackgroundSettings {
  path: string | null;
  blur: number;
  dim: number;
  fit: "cover" | "contain" | "tile";
}

/** NetEase stream quality: standard 128k, exhigh 320k MP3, lossless FLAC, hires. */
export type NeteaseQuality = "standard" | "exhigh" | "lossless" | "hires";

/** The NetEase qualities offered, lowest first. */
export const NETEASE_QUALITIES: [NeteaseQuality, string][] = [
  ["standard", "标准"],
  ["exhigh", "极高"],
  ["lossless", "无损"],
  ["hires", "Hi-Res"],
];

export interface Settings {
  /** UI language; "auto" follows the system. */
  language: LangSetting;
  theme: ThemeMode;
  accent: string;
  dynamicAccent: boolean;
  background: BackgroundSettings;
  coverBackground: boolean;
  weather: WeatherSettings;
  season: SeasonSettings;
  seekStep: number;
  jumpStep: number;
  resume: boolean;
  volume: number;
  muted: boolean;
  mode: PlayMode;
  rate: number;
  lyricFontSize: number;
  lyricAlign: "center" | "left";
  showTranslation: boolean;
  karaoke: boolean;
  playlistOpen: boolean;
  libraryAutoRescan: boolean;
  libraryRecordPlays: boolean;
  /** Closing the window keeps the app (and playback) running in the menu bar. */
  runInBackground: boolean;
  /** Experimental NetEase Cloud Music section (off by default). */
  netease: { enabled: boolean; quality: NeteaseQuality };
  /** Audio player look: one cover, or the play queue as a Cover Flow. */
  playerStyle: "classic" | "flow";
  /** Height (px) the user gave the local playlists in the library sidebar; null: as tall as they are. */
  sidebarPlaylistsHeight: number | null;
  /** The library sidebar is folded into a column of icons. */
  sidebarCollapsed: boolean;
  /** macOS 26+: buttons, the sidebar and settings controls use the system's Liquid Glass. */
  liquidGlass: boolean;
  /** A video keeps playing when its window is closed to the background. */
  videoInBackground: boolean;
  /** Play the next item when a song / a video ends ("single" mode repeats regardless). */
  autoNextAudio: boolean;
  autoNextVideo: boolean;
  /** Show the song title next to the menu bar icon. */
  trayShowTitle: boolean;
  /** Private playback: opened files leave no history (recent list, plays, positions). */
  privateMode: boolean;
  /** The interface font the user chose (a copy in the app's data); null: the system's. */
  uiFont: UiFont | null;
  /** Listening time is recorded (see stores/listening.ts). */
  listeningStats: boolean;
  /** Easter eggs wake when their conditions are met (off by default). */
  eggs: boolean;
  /** Cache size (MB) past which the oldest cache files are deleted, silently; 0: no limit. */
  cacheLimitMB: number;
  /** Background upkeep every 30 minutes, so long sessions stay smooth. */
  autoOptimize: boolean;
  /** Files played through an ffmpeg copy because WebKit's clock drifts on them. */
  precisePaths: string[];
  /** Active lyric line colour on the lyrics page (null: theme colour). */
  lyricHighlight: string | null;
  desktopLyrics: DesktopLyricsSettings;
  update: UpdateSettings;
  lan: LanSettings;
  tapCompensation: number;
  asr: AsrSettings;
  recent: string[];
  positions: Record<string, number>;
  lyricOffsets: Record<string, number>;
}

/** A font file used for the interface; glyphs it lacks come from the system's fonts. */
export interface UiFont {
  path: string;
  name: string;
}

/** LAN sync playback. */
export interface LanSettings {
  /** Other devices can find this one and send media to it. */
  enabled: boolean;
  /** A received file follows the sender's playback (the offer dialog can change it each time). */
  follow: boolean;
  /** Name shown to other devices ("": the computer's name). */
  name: string;
}

interface SettingsStore extends Settings {
  set: (p: Partial<Settings>) => void;
  setAsr: (p: Partial<AsrSettings>) => void;
  setBackground: (p: Partial<BackgroundSettings>) => void;
  setWeather: (p: Partial<WeatherSettings>) => void;
  addRecent: (path: string) => void;
  savePosition: (path: string, t: number | null) => void;
  setLyricOffset: (path: string, offset: number) => void;
}

export const LYRIC_SIZE_MIN = 14;
export const LYRIC_SIZE_MAX = 56;
export const clampLyricSize = (v: number) => Math.min(LYRIC_SIZE_MAX, Math.max(LYRIC_SIZE_MIN, Math.round(v)));

export const ACCENT_PRESETS = ["#66ccff", "#7c5cff", "#13ce66", "#ff7849", "#ff4d8d", "#f7b500", "#00b8a9", "#8e8e93"];

export const defaultSettings: Settings = {
  language: "auto",
  theme: "system",
  accent: ACCENT_PRESETS[0],
  dynamicAccent: false,
  background: { path: null, blur: 16, dim: 0.35, fit: "cover" },
  coverBackground: true,
  weather: { source: "auto", city: null, motion: true, timeAccent: true },
  season: { southern: false, motion: true },
  seekStep: 5,
  jumpStep: 15,
  resume: true,
  volume: 0.8,
  muted: false,
  mode: "loop",
  rate: 1,
  lyricFontSize: 22,
  lyricAlign: "center",
  showTranslation: true,
  karaoke: true,
  playlistOpen: true,
  libraryAutoRescan: true,
  libraryRecordPlays: true,
  runInBackground: true,
  videoInBackground: false,
  netease: { enabled: false, quality: "exhigh" },
  sidebarPlaylistsHeight: null,
  sidebarCollapsed: false,
  liquidGlass: true,
  playerStyle: "classic",
  autoNextAudio: true,
  autoNextVideo: false,
  trayShowTitle: false,
  privateMode: false,
  uiFont: null,
  listeningStats: true,
  eggs: false,
  cacheLimitMB: 0,
  autoOptimize: true,
  precisePaths: [],
  lyricHighlight: null,
  desktopLyrics: { enabled: false, color: "#66ccff" },
  update: { auto: true, prerelease: null, skip: null, source: "auto" },
  lan: { enabled: true, follow: true, name: "" },
  tapCompensation: 0.15,
  asr: {
    model: "large-v3-turbo-q5_0",
    language: "auto",
    mirror: "huggingface",
    vocalFocus: true,
    simplified: true,
    useVad: true,
    wordTimestamps: true,
  },
  recent: [],
  positions: {},
  lyricOffsets: {},
};

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...defaultSettings,
      set: (p) => set(p),
      setAsr: (p) => set((s) => ({ asr: { ...s.asr, ...p } })),
      setBackground: (p) => set((s) => ({ background: { ...s.background, ...p } })),
      setWeather: (p) => set((s) => ({ weather: { ...s.weather, ...p } })),
      addRecent: (path) =>
        set((s) => ({ recent: [path, ...s.recent.filter((r) => r !== path)].slice(0, 12) })),
      savePosition: (path, t) =>
        set((s) => {
          const positions = { ...s.positions };
          if (t === null) delete positions[path];
          else positions[path] = Math.round(t);
          const keys = Object.keys(positions);
          if (keys.length > 200) delete positions[keys[0]];
          return { positions };
        }),
      setLyricOffset: (path, offset) =>
        set((s) => {
          const lyricOffsets = { ...s.lyricOffsets };
          if (Math.abs(offset) < 0.001) delete lyricOffsets[path];
          else lyricOffsets[path] = Math.round(offset * 100) / 100;
          return { lyricOffsets };
        }),
    }),
    {
      name: "lightplayer-settings",
      version: 6,
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<Settings> & { waveform?: unknown; waveformStyle?: unknown };
        // v2: default accent changed from purple to light blue.
        if (version < 2 && (!p.accent || p.accent === "#7c5cff")) p.accent = "#66ccff";
        // v4: the sound-wave animation was removed.
        delete p.waveform;
        delete p.waveformStyle;
        // v6: UI languages. Whoever used the Chinese UI keeps it; new installs follow the system.
        if (version < 6) p.language = "zh-Hans";
        return p as SettingsStore;
      },
      storage: createJSONStorage(() => {
        try {
          return localStorage;
        } catch {
          const mem = new Map<string, string>();
          return {
            getItem: (k: string) => mem.get(k) ?? null,
            setItem: (k: string, v: string) => void mem.set(k, v),
            removeItem: (k: string) => void mem.delete(k),
          };
        }
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Settings>;
        return {
          ...current,
          ...p,
          language: isLangSetting(p.language) ? p.language : current.language,
          // The archive theme (1.6.9 to 1.6.12) is gone: back to the default.
          theme: THEMES.includes(p.theme as ThemeMode) ? (p.theme as ThemeMode) : current.theme,
          asr: { ...current.asr, ...(p.asr ?? {}) },
          background: { ...current.background, ...(p.background ?? {}) },
          weather: { ...current.weather, ...(p.weather ?? {}) },
          season: { ...current.season, ...(p.season ?? {}) },
          desktopLyrics: { ...current.desktopLyrics, ...(p.desktopLyrics ?? {}) },
          update: { ...current.update, ...(p.update ?? {}) },
          lan: { ...current.lan, ...(p.lan ?? {}) },
        };
      },
    },
  ),
);
