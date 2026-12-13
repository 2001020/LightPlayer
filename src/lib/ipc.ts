// Typed wrappers around Tauri commands, plus a small in-browser fallback so the
// UI can be developed and tested with `pnpm dev` outside of Tauri.

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { stem } from "./format";
import { isWindows } from "./platform";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type MediaKind = "audio" | "video";
export type Strategy = "direct" | "audioTranscode" | "hlsRemux" | "hlsTranscode";

export interface Caps {
  hevc: boolean;
  av1: boolean;
  vp9: boolean;
  flac: boolean;
  opus: boolean;
  vorbis: boolean;
  alac: boolean;
  aiff: boolean;
  ac3: boolean;
}

export interface AudioMeta {
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  cover?: string | null;
  duration?: number | null;
}

export interface SubtitleTrack {
  label: string;
  language?: string | null;
  url: string;
  default: boolean;
}

export interface OpenedMedia {
  path: string;
  fileName: string;
  name: string;
  kind: MediaKind;
  strategy: Strategy;
  url: string;
  baseOffset: number;
  duration?: number | null;
  meta?: AudioMeta | null;
  subtitles: SubtitleTrack[];
  /** Shown once playback starts (e.g. "preview clip only"). */
  notice?: string | null;
  /** The quality an online stream actually has. */
  quality?: { level?: string | null; kbps?: number | null } | null;
}

export interface AssocKind {
  /** Extensions opened by LightPlayer by default. */
  ours: string[];
  others: string[];
}

export interface FileAssociations {
  /** Only the macOS build can change the default apps. */
  supported: boolean;
  audio: AssocKind;
  video: AssocKind;
}

export interface MediaEntry {
  path: string;
  fileName: string;
  name: string;
  kind: MediaKind;
  size: number;
}

export interface VideoInfo {
  fileName: string;
  fileSize: number;
  container: string;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  displayAspectRatio?: string | null;
  rotation?: number | null;
  fps?: number | null;
  totalBitrate?: number | null;
  videoBitrate?: number | null;
  audioBitrate?: number | null;
  videoCodec?: string | null;
  videoProfile?: string | null;
  pixFmt?: string | null;
  hdr?: string | null;
  audioCodec?: string | null;
  sampleRate?: number | null;
  channels?: number | null;
  channelLayout?: string | null;
  subtitleCount: number;
}

export type LyricsOrigin = "sidecar" | "embedded" | "library" | "ai" | "ai_reviewed" | "online";

export interface LyricsPayload {
  content: string;
  origin: LyricsOrigin;
  format: string;
  path?: string | null;
  model?: string | null;
}

export interface SavedLyrics {
  location: "same_dir" | "library";
  path: string;
  fallback: boolean;
  error?: string | null;
}

export interface ModelStatus {
  id: string;
  file: string;
  sizeMb: number;
  label: string;
  description: string;
  recommended: boolean;
  downloaded: boolean;
  partialBytes: number;
}

export interface DownloadProgress {
  id: string;
  downloaded: number;
  total: number;
  state: "downloading" | "verifying" | "done" | "error" | "cancelled";
  error?: string | null;
}

export interface AsrOptions {
  model: string;
  language: string;
  vocalFocus: boolean;
  simplified: boolean;
  useVad: boolean;
  wordTimestamps: boolean;
  title?: string | null;
  artist?: string | null;
}

export interface AsrProgressEvent {
  mediaPath: string;
  stage: "decoding" | "loading" | "transcribing" | "finishing";
  percent: number;
}

export interface AsrResult {
  lrc: string;
  lineCount: number;
  language: string;
  model: string;
}

export interface AsrDone {
  mediaPath: string;
  ok: boolean;
  cancelled: boolean;
  result?: AsrResult | null;
  error?: string | null;
}

export type TrackSource = "folder" | "played" | "added";

export interface LibraryTrack {
  path: string;
  kind: MediaKind;
  size: number;
  mtime: number;
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  albumArtist?: string | null;
  trackNo?: number | null;
  discNo?: number | null;
  year?: number | null;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  source: TrackSource;
  addedAt: number;
  playCount: number;
  lastPlayed?: number | null;
  /** Online tracks: a short tag after the title (e.g. "VIP"). */
  badge?: string;
  /** Online tracks that cannot be played (no copyright / taken down). */
  unavailable?: boolean;
}

/** Media paths of NetEase Cloud Music songs: `netease:<id>`. */
export const NETEASE_PREFIX = "netease:";
export const isCloudPath = (p: string | null | undefined) => !!p && p.startsWith(NETEASE_PREFIX);

export interface NeteaseSong {
  id: number;
  name: string;
  artists: string[];
  album: string;
  cover?: string | null;
  duration: number;
  vip: boolean;
  unavailable: boolean;
}

export interface NeteasePlaylist {
  id: number;
  name: string;
  count: number;
  cover?: string | null;
  mine: boolean;
  liked: boolean;
}

export interface NeteaseAccount {
  id: number;
  nickname: string;
  avatar?: string | null;
  vip: boolean;
}

export interface NeteaseQr {
  key: string;
  svg: string;
}

export interface NeteaseQrState {
  /** 800 expired, 801 waiting, 802 scanned, 803 signed in. */
  code: number;
  message: string;
}

export interface NeteaseComment {
  id: number;
  user: { id: number; nickname: string; avatar?: string | null };
  content: string;
  /** Milliseconds since the epoch. */
  time: number;
  likedCount: number;
  /** "IP 属地". */
  location?: string | null;
  /** The comment this one answers; content null when it was deleted. */
  replied?: { nickname: string; content?: string | null } | null;
  replyCount: number;
}

export interface NeteaseCommentPage {
  comments: NeteaseComment[];
  /** Hot comments: only on the first page of the newest ones. */
  hot: NeteaseComment[];
  moreHot: boolean;
  total: number;
  hasMore: boolean;
  cursor?: number | null;
}

export type PluginOptionValue = number | string | boolean;

export interface PluginOption {
  id: string;
  label: string;
  description?: string;
  type: "range" | "color" | "select" | "toggle";
  default: PluginOptionValue;
  /** CSS variable that receives the value. */
  var?: string;
  /** toggle: class put on <html> while on. */
  class?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  choices?: { value: string; label: string; class?: string }[];
}

export interface PluginFont {
  family: string;
  src: string;
  weight?: string | number;
  style?: string;
}

/** A plugin's manifest.json (see docs/plugins/README.md). */
export interface PluginManifest {
  manifestVersion: 1;
  id: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  homepage?: string;
  minAppVersion?: string;
  preview?: string;
  styles?: string[];
  fonts?: PluginFont[];
  strings?: string | Record<string, string>;
  config?: Record<string, unknown>;
  options?: PluginOption[];
  /** Player page layouts (JSON files, see src/layout/model.ts). */
  layouts?: string[];
}

export interface PluginEntry {
  /** Folder name; equal to the manifest id when the plugin is valid. */
  id: string;
  manifest: PluginManifest | null;
  error: string | null;
  incompatible: boolean;
}

export type InstallKind = "macApp" | "windowsSetup" | "windowsPortable" | "manual";

export interface AppInfo {
  version: string;
  prerelease: boolean;
  install: InstallKind;
}

export interface UpdateAsset {
  name: string;
  url: string;
  size: number;
  sha256?: string | null;
}

/** A newer release on GitHub. */
export interface UpdateInfo {
  version: string;
  current: string;
  tag: string;
  name: string;
  /** Release notes (Markdown). */
  notes: string;
  page: string;
  published?: string | null;
  prerelease: boolean;
  kind: InstallKind;
  /** null: no file to install automatically; open `page`. */
  asset: UpdateAsset | null;
}

export interface LibraryFolder {
  path: string;
  addedAt: number;
}

export interface UserPlaylist {
  id: string;
  name: string;
  items: string[];
  createdAt: number;
}

export interface LibraryData {
  folders: LibraryFolder[];
  tracks: LibraryTrack[];
  favorites: string[];
  playlists: UserPlaylist[];
  excluded: string[];
}

export interface LibraryProgress {
  scanning: boolean;
  done: number;
  total: number;
}

export interface WeatherPlace {
  lat: number;
  lon: number;
  source: "gps" | "ip";
  name?: string | null;
  /** Why the precise position was not used. */
  note?: string | null;
}

export interface WeatherReport {
  place: string;
  lat: number;
  lon: number;
  /** WMO weather interpretation code. */
  code: number;
  temperature: number;
  apparent: number;
  humidity: number;
  isDay: boolean;
  cloudCover: number;
  precipitation: number;
  windSpeed: number;
  windDirection: number;
  high?: number | null;
  low?: number | null;
  /** Unix seconds. */
  sunrise?: number | null;
  sunset?: number | null;
  fetchedAt: number;
}

export interface CityHit {
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export interface MediaControlEvent {
  action:
    | "play"
    | "pause"
    | "toggle"
    | "next"
    | "previous"
    | "seekBy"
    | "seekTo"
    | "privateMode"
    // The Dock menu (macOS).
    | "desktopLyrics"
    | "openFile"
    | "library"
    | "lyrics"
    | "player"
    | "settings";
  value?: number | null;
}

export const AUDIO_EXTS = [
  "mp3", "flac", "wav", "m4a", "m4b", "aac", "ogg", "oga", "opus", "ape", "wma", "aiff", "aif", "aifc", "alac",
  "wv", "dsf", "dff", "tta", "mka", "caf", "ac3", "dts", "amr", "mpc", "spx", "mp2", "au",
];
export const VIDEO_EXTS = [
  "mp4", "m4v", "mov", "mkv", "avi", "webm", "flv", "f4v", "wmv", "asf", "ts", "m2ts", "mts", "mpg", "mpeg",
  "3gp", "3g2", "rmvb", "rm", "vob", "ogv", "divx", "mxf",
];

export function extOf(path: string): string {
  const i = path.lastIndexOf(".");
  return i >= 0 ? path.slice(i + 1).toLowerCase() : "";
}

export function kindOf(path: string): MediaKind | null {
  const e = extOf(path);
  if (AUDIO_EXTS.includes(e)) return "audio";
  if (VIDEO_EXTS.includes(e)) return "video";
  return null;
}

// ------------------------------------------------------------------ LAN sync

export type LanRole = "send" | "receive";
/** Sender: connecting, waiting, sending, syncing. Receiver: offered, accepted, receiving, received, syncing, lost. Both: ended. */
export type LanStage = "connecting" | "waiting" | "sending" | "syncing" | "offered" | "accepted" | "receiving" | "received" | "lost" | "ended";

export interface LanPeer {
  name: string;
  platform: string;
  addr: string;
}

export interface LanFile {
  name: string;
  size: number;
  kind: MediaKind;
}

export interface LanSession {
  id: string;
  role: LanRole;
  stage: LanStage;
  peer: LanPeer;
  file: LanFile;
  /** Reason code once ended (or why it failed). */
  reason: string | null;
  /** Sender: the file sent. Receiver: where it was saved. */
  path: string | null;
  /** Sender: the receiver follows our playback. Receiver: we follow theirs. */
  following: boolean;
  /** Date.now() when an unanswered offer expires. */
  expiresAt: number | null;
}

export interface LanProgress {
  id: string;
  role: LanRole;
  bytes: number;
  total: number;
  speed: number;
}

export interface LanDevice {
  id: string;
  name: string;
  platform: string;
  version: string;
  /** "ip:port". */
  addr: string;
  /** Added by address. */
  manual: boolean;
}

export interface LanDevicesEvent {
  devices: LanDevice[];
  error: string | null;
}

/** The sender's playback (`at`: this computer's Date.now()). */
export interface LanSyncEvent {
  id: string;
  playing: boolean;
  pos: number;
  rate: number;
  at: number;
}

export interface LanStatus {
  running: boolean;
  port: number | null;
  addresses: string[];
  receiveDir: string | null;
  error: string | null;
  name: string;
}

export interface LanAnchor {
  path: string;
  pos: number;
  playing: boolean;
  rate: number;
  at: number;
}

export const LAN_EVENTS = {
  devices: "lan://devices",
  offer: "lan://offer",
  progress: "lan://progress",
  session: "lan://session",
  sync: "lan://sync",
} as const;

/** Largest file that can be shared (1 GiB). */
export const LAN_MAX_SIZE = 1024 ** 3;

// ------------------------------------------------------------------ browser mock
// i18n-ignore-start: pretend data for the browser preview, not UI text.

const browserFiles = new Map<string, File>();
const browserUrls = new Map<string, string>();

/** Opens a native file picker in browser dev mode and resolves registered paths. */
export function pickBrowserFiles(accept = "", multiple = true): Promise<string[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = accept;
    input.style.display = "none";
    document.body.appendChild(input);
    input.addEventListener("change", () => {
      resolve(input.files?.length ? registerBrowserFiles(input.files) : []);
      input.remove();
    });
    input.click();
  });
}

/** Registers files picked through an <input type=file> (browser dev mode only). */
export function registerBrowserFiles(files: FileList | File[]): string[] {
  const paths: string[] = [];
  for (const f of Array.from(files)) {
    const p = `browser:/${f.name}`;
    browserFiles.set(p, f);
    paths.push(p);
  }
  return paths;
}

function browserUrl(path: string): string {
  let u = browserUrls.get(path);
  if (!u) {
    const f = browserFiles.get(path);
    if (!f) throw new Error("文件不存在");
    u = URL.createObjectURL(f);
    browserUrls.set(path, u);
  }
  return u;
}

const mockLib: LibraryData = { folders: [], tracks: [], favorites: [], playlists: [], excluded: [] };

function mockTrack(path: string, source: TrackSource): LibraryTrack | null {
  const kind = kindOf(path);
  if (!kind) return null;
  const name = stem(path);
  const [artist, title] = name.includes(" - ") ? name.split(" - ", 2) : [null, name];
  return {
    path,
    kind,
    size: browserFiles.get(path)?.size ?? 0,
    mtime: 0,
    title: kind === "audio" ? title : null,
    artist: kind === "audio" ? artist : null,
    album: null,
    duration: null,
    source,
    addedAt: Math.floor(Date.now() / 1000),
    playCount: 0,
    lastPlayed: null,
  };
}

function mockLibrary(cmd: string, args: Record<string, unknown>): unknown {
  const l = mockLib;
  const pl = () => l.playlists.find((p) => p.id === args.id);
  switch (cmd) {
    case "library_get":
      return structuredClone(l);
    case "library_add_paths": {
      let files = 0;
      for (const p of args.paths as string[]) {
        if (l.tracks.some((t) => t.path === p)) continue;
        const t = mockTrack(p, "added");
        if (t) {
          l.tracks.push(t);
          files++;
        }
      }
      return { folders: 0, files };
    }
    case "library_record_play": {
      let t = l.tracks.find((x) => x.path === args.path);
      if (!t && args.add) {
        t = mockTrack(args.path as string, "played") ?? undefined;
        if (t) l.tracks.push(t);
      }
      if (t) {
        t.playCount++;
        t.lastPlayed = Math.floor(Date.now() / 1000);
      }
      return null;
    }
    case "library_trash_tracks": {
      const paths = args.paths as string[];
      const set = new Set(paths);
      l.tracks = l.tracks.filter((t) => !set.has(t.path));
      l.favorites = l.favorites.filter((p) => !set.has(p));
      for (const p of l.playlists) p.items = p.items.filter((i) => !set.has(i));
      return { trashed: paths, failed: [], error: null };
    }
    case "library_remove_tracks": {
      const set = new Set(args.paths as string[]);
      l.tracks = l.tracks.filter((t) => !set.has(t.path));
      l.favorites = l.favorites.filter((p) => !set.has(p));
      return null;
    }
    case "library_set_favorite":
      l.favorites = l.favorites.filter((p) => p !== args.path);
      if (args.on) l.favorites.unshift(args.path as string);
      return null;
    case "playlist_create": {
      const id = `pl${Math.random().toString(16).slice(2)}`;
      l.playlists.push({ id, name: (args.name as string).trim() || "新建歌单", items: [...new Set(args.items as string[])], createdAt: Date.now() / 1000 });
      return id;
    }
    case "playlist_rename":
      if (pl()) pl()!.name = args.name as string;
      return null;
    case "playlist_delete":
      l.playlists = l.playlists.filter((p) => p.id !== args.id);
      return null;
    case "playlist_set_items":
      if (pl()) pl()!.items = [...new Set(args.items as string[])];
      return null;
    default:
      return null;
  }
}

let mockAsrCancel = false;

/** Simulated recognition: a few seconds of progress, then a tiny LRC. */
function mockRecognition(mediaPath: string) {
  mockAsrCancel = false;
  let pct = 0;
  const timer = window.setInterval(() => {
    if (mockAsrCancel) {
      clearInterval(timer);
      mockEmit("asr://done", { mediaPath, ok: false, cancelled: true });
      return;
    }
    pct += 12.5;
    mockEmit("asr://progress", { mediaPath, stage: pct < 15 ? "decoding" : "transcribing", percent: Math.min(pct, 100) });
    if (pct >= 100) {
      clearInterval(timer);
      const lrc = "[00:00.50]这是浏览器预览中模拟的识别结果\n[00:03.00]第二行歌词\n";
      mockEmit("asr://done", { mediaPath, ok: true, cancelled: false, result: { lrc, lineCount: 2, language: "zh", model: "mock" } });
    }
  }, 400);
}

let mockAssoc = false;

// Browser preview of the NetEase section: a pretend account and lists.
let mockNetease = false;
let mockWebCancelled = false;
let mockQrPolls = 0;
/** A generated gradient album cover for the preview's online songs. */
const mockCover = (i: number) => {
  const h = (i * 47) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,62%)"/><stop offset="1" stop-color="hsl(${(h + 50) % 360},65%,32%)"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="72" cy="30" r="18" fill="rgba(255,255,255,.25)"/><text x="10" y="88" font-family="sans-serif" font-size="22" font-weight="700" fill="rgba(255,255,255,.9)">${i + 1}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};
const mockSongs = (seed: string, n: number): NeteaseSong[] =>
  Array.from({ length: n }, (_, i) => ({
    id: Math.abs([...seed].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 100000 * 100 + i,
    name: `${seed}示例歌曲 ${i + 1}`,
    artists: [["示例歌手", "演示乐队", "预览艺人"][i % 3]],
    album: `${seed}专辑`,
    cover: mockCover(i),
    duration: 180 + ((i * 37) % 120),
    vip: i % 4 === 1,
    unavailable: i % 9 === 7,
  }));
/** The preview account's liked songs, which start as the liked playlist's. */
let mockLikedIds: Set<number> | null = null;
const mockLiked = () => (mockLikedIds ??= new Set(mockSongs("歌单11", 24).map((s) => s.id)));
/** Pretend comments for the browser preview. */
const MOCK_TEXTS = [
  "第一次听就单曲循环了一整晚",
  "副歌一出来眼泪就下来了[大哭]",
  "十年前听不懂，现在听懂了\n可是已经回不去了",
  "有没有人和我一样是从短视频过来的",
  "前奏太好听了",
  "这首歌陪我度过了高三",
];
const MOCK_NAMES = ["听歌的人", "夏天的风", "路人甲", "月亮不睡我不睡", "云村村民", "一只猫"];
const MOCK_PLACES = ["广东", "上海", "北京", "四川", "浙江", null];
function mockComments(seed: number, n: number, likes: number, time: number): NeteaseComment[] {
  return Array.from({ length: n }, (_, i) => {
    const k = seed + i;
    return {
      id: k,
      user: { id: k, nickname: MOCK_NAMES[k % MOCK_NAMES.length], avatar: mockCover(k) },
      content: MOCK_TEXTS[k % MOCK_TEXTS.length],
      time: time - i * 3600_000 * (1 + (k % 5)),
      likedCount: Math.max(0, Math.floor(likes / (i + 1))),
      location: MOCK_PLACES[k % MOCK_PLACES.length],
      replied: k % 4 === 3 ? { nickname: MOCK_NAMES[(k + 1) % MOCK_NAMES.length], content: k % 8 === 7 ? null : "原评论内容" } : null,
      replyCount: likes > 0 && i % 3 === 0 ? 3 + (k % 40) : 0,
    };
  });
}

const mockQrSvg = () => {
  let cells = "";
  for (let y = 0; y < 25; y++)
    for (let x = 0; x < 25; x++) if ((x * 7 + y * 13 + x * y) % 5 < 2) cells += `<rect x="${x * 8 + 10}" y="${y * 8 + 10}" width="8" height="8"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220"><rect width="220" height="220" fill="#fff"/><g fill="#000">${cells}</g></svg>`;
};

/** A silent minute standing in for an online song in the browser preview. */
let silence: string | null = null;
function mockCloudMedia(path: string, level: string): OpenedMedia {
  if (!silence) {
    const rate = 8000;
    const n = rate * 60;
    const buf = new DataView(new ArrayBuffer(44 + n));
    const str = (o: number, t: string) => [...t].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
    str(0, "RIFF");
    buf.setUint32(4, 36 + n, true);
    str(8, "WAVEfmt ");
    buf.setUint32(16, 16, true);
    buf.setUint16(20, 1, true);
    buf.setUint16(22, 1, true);
    buf.setUint32(24, rate, true);
    buf.setUint32(28, rate, true);
    buf.setUint16(32, 1, true);
    buf.setUint16(34, 8, true);
    str(36, "data");
    buf.setUint32(40, n, true);
    for (let i = 0; i < n; i++) buf.setUint8(44 + i, 128);
    silence = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }
  const id = Number(path.slice(NETEASE_PREFIX.length));
  // The mock account has no Hi-Res: it falls back to lossless.
  const got = level === "hires" ? "lossless" : level;
  const kbps = { standard: 128, exhigh: 320, lossless: 925 }[got] ?? 320;
  return {
    path,
    fileName: `歌手${id % 7} - 歌曲${id}`,
    name: `歌手${id % 7} - 歌曲${id}`,
    kind: "audio",
    strategy: "direct",
    url: silence,
    baseOffset: 0,
    duration: 60,
    meta: { title: `歌曲${id}`, artist: `歌手${id % 7}`, cover: cloudCovers.get(path) ?? null },
    subtitles: [],
    quality: { level: got, kbps },
  };
}

let mockCacheBytes = 734_003_200;

/** The example plugins in `examples/plugins`, served by the Vite dev server. */
const examplePlugins = import.meta.glob<PluginManifest>("/examples/plugins/*/manifest.json", { import: "default" });
let mockRemovedPlugins = new Set<string>();
let mockUpdateCancel = false;

async function mockPlugins(): Promise<PluginEntry[]> {
  const list = await Promise.all(Object.values(examplePlugins).map((load) => load()));
  return list
    .filter((m) => !mockRemovedPlugins.has(m.id))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((m) => ({ id: m.id, manifest: m, error: null, incompatible: false }));
}

// LAN sync: two pretend devices that accept, receive and follow.
const mockLanDevices: LanDevice[] = [
  { id: "d1", name: "客厅的 Windows 电脑", platform: "windows", version: "1.6.7", addr: "192.168.1.31:47390", manual: false },
  { id: "d2", name: "书房的 iMac", platform: "macos", version: "1.6.7", addr: "192.168.1.42:47390", manual: false },
];
const mockLanSessions = new Map<string, LanSession>();
const mockLanTimers = new Map<string, number[]>();
let mockLanEnabled = true;
let mockLanName = "";

function mockLanUpdate(id: string, patch: Partial<LanSession>) {
  const s = mockLanSessions.get(id);
  if (!s || s.stage === "ended") return;
  const next = { ...s, ...patch };
  mockLanSessions.set(id, next);
  mockEmit(LAN_EVENTS.session, next);
}

function mockLanLater(id: string, ms: number, f: () => void) {
  const t = window.setTimeout(f, ms);
  mockLanTimers.set(id, [...(mockLanTimers.get(id) ?? []), t]);
}

function mockLanProgress(id: string, role: LanRole, total: number, ms: number, done: () => void) {
  const steps = Math.max(1, Math.round(ms / 150));
  for (let i = 1; i <= steps; i++) {
    mockLanLater(id, (ms / steps) * i, () => {
      if (mockLanSessions.get(id)?.stage === "ended") return;
      const bytes = Math.round((total * i) / steps);
      mockEmit(LAN_EVENTS.progress, { id, role, bytes: i === steps ? total : bytes, total, speed: total / (ms / 1000) });
      if (i === steps) done();
    });
  }
}

/** The pretend sender's playback (`window.__lpMockLanRemote({ playing, pos, rate })` changes it). */
const mockLanRemote = { pos: 42, playing: true, rate: 1, at: Date.now() };
const mockLanReceived = new Map<string, string>();

/**
 * Starts an incoming offer in the preview (`window.__lpMockLanOffer()`); with
 * a path (e.g. a "browser:" file), that file is what arrives.
 */
function mockLanOffer(path?: string) {
  const id = `in${Date.now()}`;
  if (path) mockLanReceived.set(id, path);
  const s: LanSession = {
    id,
    role: "receive",
    stage: "offered",
    peer: { name: "小周的 MacBook Pro", platform: "macos", addr: "192.168.1.20" },
    file: { name: path ? path.split("/").pop()! : "旅行 Vlog 2026.mp4", size: path ? (browserFiles.get(path)?.size ?? 1) : 812_000_000, kind: (path && kindOf(path)) || "video" },
    reason: null,
    path: null,
    following: false,
    expiresAt: Date.now() + 60_000,
  };
  mockLanSessions.set(id, s);
  mockEmit(LAN_EVENTS.offer, s);
  mockEmit(LAN_EVENTS.session, s);
  mockLanLater(id, 60_000, () => {
    if (mockLanSessions.get(id)?.stage === "offered") mockLanUpdate(id, { stage: "ended", reason: "timeout" });
  });
}
function mockLanSetRemote(r: Partial<Pick<typeof mockLanRemote, "pos" | "playing" | "rate">>) {
  const now = Date.now();
  const pos = mockLanRemote.pos + (mockLanRemote.playing ? ((now - mockLanRemote.at) / 1000) * mockLanRemote.rate : 0);
  Object.assign(mockLanRemote, { pos, at: now }, r);
  return { ...mockLanRemote };
}
if (typeof window !== "undefined" && !isTauri) {
  const w = window as unknown as Record<string, unknown>;
  w.__lpMockLanOffer = mockLanOffer;
  w.__lpMockLanRemote = mockLanSetRemote;
}

async function mockLan(cmd: string, args: Record<string, unknown>): Promise<unknown> {
  const status = (): LanStatus => ({
    running: mockLanEnabled,
    port: mockLanEnabled ? 47390 : null,
    addresses: ["192.168.1.23"],
    receiveDir: "/Users/demo/Movies/LightPlayer",
    error: null,
    name: mockLanName || "演示用的 MacBook Air",
  });
  switch (cmd) {
    case "lan_configure":
      mockLanEnabled = !!args.enabled;
      mockLanName = String(args.name ?? "");
      return status();
    case "lan_status":
      return status();
    case "lan_discover":
      if (args.on) {
        mockEmit(LAN_EVENTS.devices, { devices: [], error: null });
        window.setTimeout(() => mockEmit(LAN_EVENTS.devices, { devices: mockLanDevices.slice(0, 1), error: null }), 500);
        window.setTimeout(() => mockEmit(LAN_EVENTS.devices, { devices: [...mockLanDevices], error: null }), 1200);
      }
      return undefined;
    case "lan_probe": {
      const addr = String(args.addr ?? "");
      if (!/^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(addr)) throw new Error("unreachable");
      const d: LanDevice = { id: `m${addr}`, name: "手动添加的设备", platform: "windows", version: "1.6.7", addr: addr.includes(":") ? addr : `${addr}:47390`, manual: true };
      mockLanDevices.push(d);
      mockEmit(LAN_EVENTS.devices, { devices: [...mockLanDevices], error: null });
      return d;
    }
    case "lan_scan_subnet":
      await new Promise((r) => setTimeout(r, 1500));
      return 0;
    case "lan_send": {
      const target = args.target as { addr: string; name: string; platform: string };
      const path = String(args.path ?? "");
      const browser = browserFiles.get(path);
      const id = `out${Date.now()}`;
      const s: LanSession = {
        id,
        role: "send",
        stage: "connecting",
        peer: { name: target.name, platform: target.platform, addr: target.addr },
        file: { name: path.split(/[\\/]/).pop() ?? path, size: browser?.size ?? 48_200_000, kind: kindOf(path) ?? "audio" },
        reason: null,
        path,
        following: false,
        expiresAt: null,
      };
      mockLanSessions.set(id, s);
      mockEmit(LAN_EVENTS.session, s);
      mockLanLater(id, 300, () => mockLanUpdate(id, { stage: "waiting", expiresAt: Date.now() + 60_000 }));
      mockLanLater(id, 2000, () => {
        mockLanUpdate(id, { stage: "sending", expiresAt: null });
        mockLanProgress(id, "send", s.file.size, 4000, () => mockLanUpdate(id, { stage: "syncing", following: true }));
      });
      return id;
    }
    case "lan_cancel": {
      const id = String(args.id);
      const s = mockLanSessions.get(id);
      if (s) mockLanUpdate(id, { stage: "ended", reason: s.role === "send" ? (s.stage === "syncing" ? "stopped" : "canceled") : s.stage === "receiving" ? "canceled" : "left" });
      for (const t of mockLanTimers.get(id) ?? []) clearTimeout(t);
      return undefined;
    }
    case "lan_answer": {
      const id = String(args.id);
      const s = mockLanSessions.get(id);
      if (!s || s.stage !== "offered") return false;
      if (!args.accept) {
        mockLanUpdate(id, { stage: "ended", reason: "declined" });
        return true;
      }
      const follow = !!args.follow;
      mockLanUpdate(id, { stage: "accepted", following: follow, expiresAt: null });
      mockLanLater(id, 300, () => {
        mockLanUpdate(id, { stage: "receiving" });
        mockLanProgress(id, "receive", s.file.size, 5000, () => {
          mockLanUpdate(id, { stage: "received", path: mockLanReceived.get(id) ?? `/Users/demo/Movies/LightPlayer/${s.file.name}` });
          if (!follow) return mockLanUpdate(id, { stage: "ended", reason: "done" });
          mockLanSetRemote({});
          const beat = () => {
            if (mockLanSessions.get(id)?.stage === "ended") return;
            mockLanSetRemote({});
            const { pos, playing, rate } = mockLanRemote;
            mockEmit(LAN_EVENTS.sync, { id, playing, pos, rate, at: Date.now() });
            if (mockLanSessions.get(id)?.stage === "received") mockLanUpdate(id, { stage: "syncing" });
            mockLanLater(id, 1000, beat);
          };
          beat();
        });
      });
      return true;
    }
    case "lan_follow":
      mockLanUpdate(String(args.id), { following: !!args.on });
      return undefined;
    default:
      return undefined;
  }
}

async function mock<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  const path = (args.path ?? args.mediaPath) as string | undefined;
  if (cmd.startsWith("library_") || cmd.startsWith("playlist_")) return mockLibrary(cmd, args) as T;
  if (cmd.startsWith("lan_")) return mockLan(cmd, args) as T;
  switch (cmd) {
    case "open_media": {
      if (isCloudPath(path)) return mockCloudMedia(path!, String(args.quality ?? "exhigh")) as T;
      const kind = kindOf(path!) ?? "audio";
      const name = stem(path!);
      const [artist, title] = name.includes(" - ") ? name.split(" - ", 2) : [null, name];
      return {
        path,
        fileName: path!.slice(9),
        name,
        kind,
        strategy: "direct",
        url: browserUrl(path!),
        baseOffset: 0,
        duration: null,
        meta: kind === "audio" ? { title, artist } : null,
        subtitles: [],
      } as T;
    }
    case "scan_playlist": {
      const kind = kindOf(path!);
      return [...browserFiles.keys()]
        .filter((p) => kindOf(p) === kind)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((p) => ({ path: p, fileName: p.slice(9), name: stem(p), kind, size: browserFiles.get(p)!.size })) as T;
    }
    case "find_lyrics": {
      const s = stem(path!).toLowerCase();
      for (const [p, f] of browserFiles) {
        const e = extOf(p);
        if (["lrc", "srt", "vtt", "txt"].includes(e) && stem(p).toLowerCase() === s) {
          return { content: await f.text(), origin: "sidecar", format: e, path: p } as T;
        }
      }
      return null as T;
    }
    case "read_text_file":
      return (await browserFiles.get(path!)?.text()) as T;
    case "save_lyrics":
      return { location: "library", path: "browser", fallback: false } as T;
    case "asr_models":
      // Pretend the default models are present so the task UI can be tried.
      return ["large-v3-turbo-q5_0", "silero-vad"].map((id) => ({
        id,
        file: `${id}.bin`,
        sizeMb: 0,
        label: id,
        description: "",
        recommended: false,
        downloaded: true,
        partialBytes: 0,
      })) as T;
    case "asr_start":
      mockRecognition(path!);
      return undefined as T;
    case "asr_cancel":
      mockAsrCancel = true;
      return undefined as T;
    case "take_pending_open":
      return [] as T;
    case "file_associations": {
      // Browser preview: pretend to be the Mac app, half set up.
      const all = { audio: ["mp3", "flac", "wav", "m4a"], video: ["mp4", "mkv", "mov"] };
      return {
        supported: true,
        audio: { ours: mockAssoc ? all.audio : [], others: mockAssoc ? [] : all.audio },
        video: { ours: mockAssoc ? all.video : ["mp4"], others: mockAssoc ? [] : ["mkv", "mov"] },
      } as T;
    }
    case "set_file_associations":
      mockAssoc = true;
      return [] as T;
    case "netease_status":
      return { account: mockNetease ? { id: 1, nickname: "预览用户", avatar: null, vip: false } : null } as T;
    case "netease_qr_start":
      mockQrPolls = 0;
      return { key: "preview", svg: mockQrSvg() } as T;
    case "netease_qr_check": {
      mockQrPolls++;
      const code = mockQrPolls < 3 ? 801 : mockQrPolls < 5 ? 802 : 803;
      if (code === 803) mockNetease = true;
      return { code, message: "" } as T;
    }
    case "netease_web_login":
      await new Promise((r) => setTimeout(r, 1500));
      if (mockWebCancelled) {
        mockWebCancelled = false;
        return null as T;
      }
      mockNetease = true;
      return { id: 1, nickname: "预览用户", avatar: null, vip: true } as T;
    case "netease_web_login_cancel":
      mockWebCancelled = true;
      return undefined as T;
    case "netease_login_cookie":
      mockNetease = true;
      return { id: 1, nickname: "预览用户", avatar: null, vip: false } as T;
    case "netease_logout":
      mockNetease = false;
      return undefined as T;
    case "netease_playlists":
      return [
        { id: 11, name: "预览用户喜欢的音乐", count: 24, cover: null, mine: true, liked: true },
        { id: 12, name: "通勤路上", count: 12, cover: null, mine: true, liked: false },
        { id: 13, name: "收藏的歌单", count: 30, cover: null, mine: false, liked: false },
      ] as T;
    case "netease_playlist":
      return (Number(args.id) === 11 ? mockSongs("歌单11", 24).filter((s) => mockLiked().has(s.id)) : mockSongs(`歌单${args.id}`, 12)) as T;
    case "exact_audio":
      // Online songs: a decoded copy, ready a moment later.
      if (!isCloudPath(path)) return null as T;
      await new Promise((r) => setTimeout(r, 800));
      return mockCloudMedia(path!, String(args.quality ?? "exhigh")).url as T;
    case "cache_size":
      return mockCacheBytes as T;
    case "cache_clear": {
      const freed = mockCacheBytes;
      mockCacheBytes = 0;
      return freed as T;
    }
    case "cache_trim": {
      if (mockCacheBytes <= Number(args.limit)) return 0 as T;
      const freed = mockCacheBytes - Number(args.target);
      mockCacheBytes = Number(args.target);
      return freed as T;
    }
    case "netease_daily":
      return mockSongs("推荐", 30) as T;
    case "netease_liked_ids":
      return [...mockLiked()] as T;
    case "netease_like":
      await new Promise((r) => setTimeout(r, 300));
      if (args.on) mockLiked().add(Number(args.id));
      else mockLiked().delete(Number(args.id));
      return undefined as T;
    case "netease_search":
      return mockSongs(String(args.query ?? ""), 20) as T;
    case "netease_comments": {
      await new Promise((r) => setTimeout(r, 300));
      const offset = Number(args.offset ?? 0);
      if (args.hot) {
        const n = Math.max(0, Math.min(20, 45 - offset));
        return { comments: mockComments(1000 + offset, n, 50000 / (offset + 1), Date.now() - 400 * 86400_000), hot: [], moreHot: false, total: 45, hasMore: offset + n < 45, cursor: null } as T;
      }
      const start = Number(args.before ?? Date.now());
      const page = mockComments(5000 + offset, 20, 30, start - 60_000);
      return {
        comments: page,
        hot: offset === 0 ? mockComments(1000, 15, 98765, Date.now() - 400 * 86400_000) : [],
        moreHot: true,
        total: 12345,
        hasMore: offset < 80,
        cursor: page[page.length - 1].time,
      } as T;
    }
    case "netease_comment_replies": {
      await new Promise((r) => setTimeout(r, 300));
      const seed = Number(args.parent) * 10 + (args.time ? 5 : 0);
      return { comments: mockComments(seed, 5, 3, Number(args.time ?? Date.now())), hot: [], moreHot: false, total: 10, hasMore: !args.time, cursor: Date.now() - 86400_000 } as T;
    }
    case "server_base":
      return "" as T;
    case "app_info":
      return { version: __APP_VERSION__, prerelease: /[a-z]/i.test(__APP_VERSION__), install: "manual" } as T;
    case "update_check":
      await new Promise((r) => setTimeout(r, 400));
      // Set window.__lpMockUpdate in the browser preview to see an update.
      if (!(window as { __lpMockUpdate?: boolean }).__lpMockUpdate) return null as T;
      return {
        version: "1.6.1",
        current: __APP_VERSION__,
        tag: "v1.6.1",
        name: "LightPlayer v1.6.1",
        notes: "# LightPlayer 1.6.1\n\n修复与改进。\n\n## 新功能\n\n- **示例**：这是预览中的更新说明，带有 `代码` 和[链接](https://github.com)。\n  - 第二层列表\n- 另一项\n\n## 已知限制\n\n- 预览中不能真的安装。",
        page: "https://github.com/2001020/LightPlayer/releases",
        published: new Date().toISOString(),
        prerelease: false,
        kind: "macApp",
        asset: { name: "LightPlayer_1.6.1_aarch64.app.zip", url: "", size: 44_400_000, sha256: null },
      } as T;
    case "update_download": {
      mockUpdateCancel = false;
      const total = 44_400_000;
      // Uneven like a real download: the speed jumps around and is sometimes 0.
      const speeds = [0, 850_000, 12_400_000, 0, 3_100_000, 980_000, 22_200_000];
      for (let i = 0, got = 0; got < total; i++, got += 1_110_000) {
        await new Promise((r) => setTimeout(r, 160));
        if (mockUpdateCancel) throw new Error("已取消");
        mockEmit("update://progress", { received: got, total, speed: speeds[i % speeds.length], connections: 16, sources: args.source === "auto" ? 5 : 1, host: "github.com" });
      }
      mockEmit("update://progress", { received: total, total, speed: 0, connections: 0 });
      return "/mock/LightPlayer_1.6.1_aarch64.app.zip" as T;
    }
    case "update_startup":
      return false as T;
    case "glass_enable":
      return false as T;
    case "native_rail_available":
      return false as T;
    case "native_rail_update":
      return undefined as T;
    case "ui_shot":
      return new URLSearchParams(location.search).get("shot") as T;
    case "ui_log":
      console.log(`[ui] ${String(args?.line)}`);
      return undefined as T;
    case "update_cancel":
      mockUpdateCancel = true;
      return undefined as T;
    case "update_install":
      throw new Error("浏览器预览中不能安装更新");
    case "plugins_list":
      return (await mockPlugins()) as T;
    case "plugin_remove":
      mockRemovedPlugins.add(String(args.id));
      return undefined as T;
    case "plugin_install":
      if (String(args.path) === "restore") {
        mockRemovedPlugins = new Set();
        return "example.minimal-player" as T;
      }
      throw new Error("浏览器预览中不能安装插件");
    case "plugins_open_dir":
      return undefined as T;
    case "layout_asset_add":
    case "layout_export":
      throw new Error("浏览器预览中不能使用此功能");
    case "ffmpeg_available":
      return true as T;
    case "weather_locate":
      return { lat: 31.23, lon: 121.47, source: "ip", name: "Shanghai", note: "此系统不支持定位服务" } as T;
    case "weather_fetch": {
      const now = Math.floor(Date.now() / 1000);
      const day = new Date();
      day.setHours(0, 0, 0, 0);
      const midnight = Math.floor(day.getTime() / 1000);
      return {
        place: (args.name as string | undefined) || "上海",
        lat: args.lat,
        lon: args.lon,
        code: 2,
        temperature: 23.4,
        apparent: 24.8,
        humidity: 68,
        isDay: true,
        cloudCover: 55,
        precipitation: 0,
        windSpeed: 11,
        windDirection: 120,
        high: 26,
        low: 19,
        sunrise: midnight + 6 * 3600,
        sunset: midnight + 18 * 3600,
        fetchedAt: now,
      } as T;
    }
    case "weather_search": {
      const q = String(args.query ?? "").trim();
      const all: CityHit[] = [
        { name: "北京", region: "中国", lat: 39.91, lon: 116.4 },
        { name: "杭州市", region: "浙江省，中国", lat: 30.29, lon: 120.16 },
        { name: "哈尔滨", region: "黑龙江省，中国", lat: 45.75, lon: 126.65 },
        { name: "伦敦", region: "英格兰，英国", lat: 51.51, lon: -0.13 },
      ];
      return all.filter((c) => q && (c.name.includes(q) || c.region.includes(q))) as T;
    }
    case "get_video_info":
      return { fileName: path, fileSize: browserFiles.get(path!)?.size ?? 0, container: "—", subtitleCount: 0 } as T;
    default:
      return undefined as T;
  }
}

// i18n-ignore-end

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return isTauri ? invoke<T>(cmd, args) : mock<T>(cmd, args);
}

export const api = {
  openMedia: (path: string, caps: Caps, precise = false, quality?: string) =>
    call<OpenedMedia>("open_media", { path, caps, precise, quality }),
  neteaseStatus: () => call<{ account: NeteaseAccount | null }>("netease_status"),
  neteaseQrStart: () => call<NeteaseQr>("netease_qr_start"),
  neteaseQrCheck: (key: string) => call<NeteaseQrState>("netease_qr_check", { key }),
  neteaseLoginCookie: (cookie: string) => call<NeteaseAccount>("netease_login_cookie", { cookie }),
  /** Resolves once signed in on the web page, or null when its window was closed. */
  neteaseWebLogin: () => call<NeteaseAccount | null>("netease_web_login"),
  neteaseWebLoginCancel: () => call<void>("netease_web_login_cancel"),
  neteaseLogout: () => call<void>("netease_logout"),
  neteasePlaylists: () => call<NeteasePlaylist[]>("netease_playlists"),
  neteasePlaylist: (id: number) => call<NeteaseSong[]>("netease_playlist", { id }),
  neteaseDaily: () => call<NeteaseSong[]>("netease_daily"),
  neteaseSearch: (query: string) => call<NeteaseSong[]>("netease_search", { query }),
  neteaseLikedIds: () => call<number[]>("netease_liked_ids"),
  neteaseLike: (id: number, on: boolean) => call<void>("netease_like", { id, on }),
  neteaseComments: (id: number, hot: boolean, offset: number, before?: number | null) =>
    call<NeteaseCommentPage>("netease_comments", { id, hot, offset, before: before ?? null }),
  neteaseCommentReplies: (id: number, parent: number, time?: number | null) =>
    call<NeteaseCommentPage>("netease_comment_replies", { id, parent, time: time ?? null }),
  cacheSize: () => call<number>("cache_size"),
  /** Deletes the cache files except those behind `keep` (URLs in use); returns the bytes freed. */
  cacheClear: (keep: string[]) => call<number>("cache_clear", { keep }),
  /** Past `limit` bytes, deletes the least recently used cache files (not those behind `keep`) down to `target`. */
  cacheTrim: (limit: number, target: number, keep: string[]) => call<number>("cache_trim", { limit, target, keep }),
  /** URL of an exact-seeking copy of an MP3/FLAC (null when the file seeks exactly). */
  exactAudio: (path: string, quality?: string) => call<string | null>("exact_audio", { path, quality }),
  requestStream: (path: string, start: number, transcode: boolean) =>
    call<{ url: string; baseOffset: number }>("request_stream", { path, start, transcode }),
  stopStreams: () => call<void>("stop_streams"),
  scanPlaylist: (path: string, kind?: MediaKind) => call<MediaEntry[]>("scan_playlist", { path, kind }),
  getVideoInfo: (path: string) => call<VideoInfo>("get_video_info", { path }),
  findLyrics: (path: string) => call<LyricsPayload | null>("find_lyrics", { path }),
  readTextFile: (path: string) => call<string>("read_text_file", { path }),
  writeTextFile: (path: string, content: string) => call<void>("write_text_file", { path, content }),
  writeBase64File: (path: string, data: string) => call<void>("write_base64_file", { path, data }),
  saveLyrics: (mediaPath: string, content: string, target: "same_dir" | "library", origin?: LyricsOrigin) =>
    call<SavedLyrics>("save_lyrics", { mediaPath, content, target, origin }),
  removeLibraryLyrics: (path: string) => call<void>("remove_library_lyrics", { path }),
  asrModels: () => call<ModelStatus[]>("asr_models"),
  asrDownload: (id: string, mirror: string) => call<void>("asr_download", { id, mirror }),
  asrCancelDownload: (id: string) => call<void>("asr_cancel_download", { id }),
  asrDeleteModel: (id: string) => call<void>("asr_delete_model", { id }),
  asrStart: (path: string, options: AsrOptions) => call<void>("asr_start", { path, options }),
  asrCancel: () => call<void>("asr_cancel"),
  serverBase: () => call<string>("server_base"),
  appInfo: () => call<AppInfo>("app_info"),
  updateCheck: (includePrerelease: boolean) => call<UpdateInfo | null>("update_check", { includePrerelease }),
  /** Downloads an update (progress: "update://progress"); returns the file path. */
  updateDownload: (asset: UpdateAsset, source: string) => call<string>("update_download", { asset, source }),
  updateCancel: () => call<void>("update_cancel"),
  /** macOS 26+: lets WebKit draw the system's Liquid Glass; false where it can't. */
  glassEnable: (on: boolean) => call<boolean>("glass_enable", { on }),
  nativeRailAvailable: () => call<boolean>("native_rail_available"),
  nativeRailUpdate: (state: string) => call<void>("native_rail_update", { state }),
  /** The CI screenshot run (LP_UI_SHOT), or null. */
  uiShot: () => call<string | null>("ui_shot"),
  uiLog: (line: string) => call<void>("ui_log", { line }),
  /** At launch: true when the last automatic install did not complete (also clears old downloads). */
  updateStartup: () => call<boolean>("update_startup"),
  /** Installs a downloaded update: the app quits and restarts as the new version. */
  updateInstall: (path: string) => call<void>("update_install", { path }),
  pluginsList: () => call<PluginEntry[]>("plugins_list"),
  /** Installs a plugin folder or .lpplugin file; fails with "PLUGIN_EXISTS" unless `replace`. */
  pluginInstall: (path: string, replace: boolean) => call<string>("plugin_install", { path, replace }),
  pluginRemove: (id: string) => call<void>("plugin_remove", { id }),
  pluginsOpenDir: () => call<void>("plugins_open_dir"),
  /** Copies a picture for a player layout into the app's data; returns its "asset:" name. */
  layoutAssetAdd: (path: string) => call<string>("layout_asset_add", { path }),
  /** Writes a layout (and its pictures) as a .lpplugin file. */
  layoutExport: (dest: string, layout: unknown) => call<void>("layout_export", { dest, layout }),
  importBackground: (path: string) => call<string>("import_background", { path }),
  /** Copies an interface font into the app's data (a collection's first font); returns the copy and the font's name. */
  importFont: (path: string) => call<{ path: string; name: string }>("import_font", { path }),
  takePendingOpen: () => call<string[]>("take_pending_open"),
  fileAssociations: () => call<FileAssociations>("file_associations"),
  /** Returns the extensions that could not be changed. */
  setFileAssociations: (audio: boolean, video: boolean) => call<string[]>("set_file_associations", { audio, video }),
  nowPlayingMetadata: (m: { title: string; artist?: string | null; album?: string | null; duration?: number | null; cover?: string | null }) =>
    call<void>("now_playing_metadata", m),
  nowPlayingState: (playing: boolean, position?: number) => call<void>("now_playing_state", { playing, position }),
  /** The UI language and the menu bar menu's labels in it. */
  uiLanguage: (lang: string, labels: Record<string, string>) => call<void>("ui_language", { lang, labels }),
  ffmpegAvailable: () => call<boolean>("ffmpeg_available"),
  setBackgroundPrefs: (runInBackground: boolean, showTitle: boolean, privateMode: boolean) =>
    call<void>("set_background_prefs", { runInBackground, showTitle, privateMode }),
  desktopLyricsSet: (show: boolean) => call<void>("desktop_lyrics_set", { show }),
  weatherLocate: () => call<WeatherPlace>("weather_locate"),
  weatherFetch: (lat: number, lon: number, name?: string | null) => call<WeatherReport>("weather_fetch", { lat, lon, name: name ?? null }),
  weatherSearch: (query: string) => call<CityHit[]>("weather_search", { query }),
  libraryGet: () => call<LibraryData>("library_get"),
  libraryAddFolder: (path: string) => call<boolean>("library_add_folder", { path }),
  libraryRemoveFolder: (path: string) => call<void>("library_remove_folder", { path }),
  libraryRescan: () => call<void>("library_rescan"),
  libraryAddPaths: (paths: string[]) => call<{ folders: number; files: number }>("library_add_paths", { paths }),
  libraryRemoveTracks: (paths: string[]) => call<void>("library_remove_tracks", { paths }),
  libraryTrashTracks: (paths: string[]) => call<{ trashed: string[]; failed: string[]; error?: string | null }>("library_trash_tracks", { paths }),
  libraryImportFolder: (path: string) => call<{ playlistId: string; name: string; files: number }>("library_import_folder", { path }),
  libraryRecordPlay: (path: string, add: boolean) => call<void>("library_record_play", { path, add }),
  librarySetFavorite: (path: string, on: boolean) => call<void>("library_set_favorite", { path, on }),
  playlistCreate: (name: string, items: string[]) => call<string>("playlist_create", { name, items }),
  playlistRename: (id: string, name: string) => call<void>("playlist_rename", { id, name }),
  playlistDelete: (id: string) => call<void>("playlist_delete", { id }),
  playlistSetItems: (id: string, items: string[]) => call<void>("playlist_set_items", { id, items }),
  lanConfigure: (enabled: boolean, name: string) => call<LanStatus>("lan_configure", { enabled, name }),
  lanStatus: () => call<LanStatus>("lan_status"),
  lanDiscover: (on: boolean) => call<void>("lan_discover", { on }),
  /** Adds the device at "ip" or "ip:port"; rejects with a reason code. */
  lanProbe: (addr: string) => call<LanDevice>("lan_probe", { addr }),
  /** Asks every address of the local network; returns how many answered. */
  lanScanSubnet: () => call<number>("lan_scan_subnet"),
  /** Starts sending a file; returns the session id (rejects with a reason code). */
  lanSend: (target: Pick<LanDevice, "addr" | "id" | "name" | "platform">, path: string) => call<string>("lan_send", { target, path }),
  lanCancel: (id: string) => call<void>("lan_cancel", { id }),
  lanAnswer: (id: string, accept: boolean, follow: boolean) => call<boolean>("lan_answer", { id, accept, follow }),
  lanFollow: (id: string, on: boolean) => call<void>("lan_follow", { id, on }),
  lanPublish: (anchor: LanAnchor) => call<void>("lan_publish", { anchor }),
  lanOpenReceiveDir: () => call<void>("lan_open_receive_dir"),
};

// Browser preview: events emitted by the mock backend.
const mockBus = new Map<string, Set<(payload: unknown) => void>>();
function mockEmit(event: string, payload: unknown) {
  for (const h of mockBus.get(event) ?? []) h(payload);
}

export function on<T>(event: string, handler: (payload: T) => void): Promise<UnlistenFn> {
  if (!isTauri) {
    const set = mockBus.get(event) ?? new Set();
    mockBus.set(event, set);
    const h = handler as (payload: unknown) => void;
    set.add(h);
    return Promise.resolve(() => void set.delete(h));
  }
  return listen<T>(event, (e) => handler(e.payload));
}

let serverBaseCache: string | null = null;

/** URL for a local file served by the backend media server (e.g. background images). */
export async function localFileUrl(path: string): Promise<string> {
  if (!isTauri) return browserFiles.has(path) ? browserUrl(path) : path;
  if (serverBaseCache === null) serverBaseCache = await api.serverBase();
  return `${serverBaseCache}/file?p=${encodeURIComponent(path)}`;
}

/** Base URL of an installed plugin's files (ends with "/"). */
export async function pluginBaseUrl(id: string): Promise<string> {
  if (!isTauri) return `/examples/plugins/${encodeURIComponent(id)}/`;
  if (serverBaseCache === null) serverBaseCache = await api.serverBase();
  return `${serverBaseCache}/plugin/${encodeURIComponent(id)}/`;
}

/** URL of a player layout picture: "asset:<name>", "plugin:<id>/<path>" or a data: URL. */
export function layoutImageUrl(src: string): string | null {
  if (src.startsWith("data:image/")) return src;
  const asset = /^asset:([0-9a-f]+\.[a-z]+)$/.exec(src);
  const plugin = /^plugin:([a-z0-9.-]+)\/(.+)$/.exec(src);
  const path = (p: string) => p.split("/").map(encodeURIComponent).join("/");
  if (!isTauri) return plugin ? `/examples/plugins/${plugin[1]}/${path(plugin[2])}` : null;
  if (serverBaseCache === null) return null;
  if (asset) return `${serverBaseCache}/asset/${asset[1]}`;
  if (plugin) return `${serverBaseCache}/plugin/${plugin[1]}/${path(plugin[2])}`;
  return null;
}

/** Thumbnail (album art or video frame) for a library item; null in browser mode. */
/** Cover image URLs of online tracks, by media path (see `thumbUrl`). */
export const cloudCovers = new Map<string, string>();

/** An online image or stream relayed by the local media server. */
export function remoteUrl(url: string): string | null {
  if (!isTauri) return url;
  if (serverBaseCache === null) return null;
  return `${serverBaseCache}/remote?u=${encodeURIComponent(url)}`;
}

export function thumbUrl(path: string, size = 256): string | null {
  if (isCloudPath(path)) {
    const cover = cloudCovers.get(path);
    if (!cover) return null;
    return cover.startsWith("data:") ? cover : remoteUrl(`${cover}?param=${size}y${size}`);
  }
  if (!isTauri || serverBaseCache === null) return null;
  return `${serverBaseCache}/thumb?p=${encodeURIComponent(path)}&s=${size}`;
}

/** Loads the media server base so `thumbUrl` can be used synchronously. */
export async function ensureServerBase(): Promise<void> {
  if (isTauri && serverBaseCache === null) serverBaseCache = await api.serverBase();
}

export function detectCaps(): Caps {
  const v = document.createElement("video");
  const a = document.createElement("audio");
  const ok = (s: string) => s === "probably" || s === "maybe";
  return {
    hevc: ok(v.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"')),
    av1: ok(v.canPlayType('video/mp4; codecs="av01.0.05M.08"')),
    vp9: ok(v.canPlayType('video/webm; codecs="vp9"')),
    flac: ok(a.canPlayType("audio/flac")) || ok(a.canPlayType("audio/x-flac")),
    opus: ok(a.canPlayType('audio/ogg; codecs="opus"')),
    vorbis: ok(a.canPlayType('audio/ogg; codecs="vorbis"')),
    // macOS (WebKit) keeps playing these directly as before; WebView2 says
    // what it can decode.
    alac: !isWindows || ok(a.canPlayType('audio/mp4; codecs="alac"')),
    aiff: !isWindows || ok(a.canPlayType("audio/aiff")) || ok(a.canPlayType("audio/x-aiff")),
    ac3: !isWindows || ok(v.canPlayType('video/mp4; codecs="ac-3"')),
  };
}
