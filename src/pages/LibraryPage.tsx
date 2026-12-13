// Media library: folders scanned recursively, played / dropped files,
// favourites and user playlists, browsed by song, album, artist or video.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as C from "../core/controller";
import {
  deletePlaylist,
  importFolderAsPlaylist,
  newPlaylist,
  openAlbumMenu,
  openTrackMenu,
  playTracks,
  renamePlaylist,
  shuffleTracks,
} from "../core/library/actions";
import { derive, filterTracks, playlistTracks, UNKNOWN_ALBUM, UNKNOWN_ARTIST, type Album, type Artist } from "../core/library/views";
import { Icon, NeteaseLogo, type IconName } from "../components/Icon";
import { openMenuAt, sep, type MenuItem } from "../components/ContextMenu";
import { Thumb, TrackTable } from "../components/TrackTable";
import { tip } from "../components/Tooltip";
import { formatTime, stem } from "../lib/format";
import { type LibraryTrack } from "../lib/ipc";
import { useLibrary, type LibraryNav } from "../stores/library";
import { loadNeteaseList, refreshNetease, searchNetease, useNetease } from "../stores/netease";
import { usePlayer, useUI } from "../stores/player";
import { useSettings } from "../stores/settings";
import { ListeningView } from "../components/ListeningStats";
import { TRASH } from "../lib/platform";
import { joinParts, tr } from "../i18n";
import { useNativeRail } from "../core/nativeRail";

/** The views, with their SF Symbols for the native rail (core/nativeRail). */
const NAV: { view: "songs" | "albums" | "artists" | "videos" | "favorites" | "recent" | "listening"; label: string; icon: IconName; symbol: string }[] = [
  { view: "songs", label: "歌曲", icon: "music", symbol: "music.note" },
  { view: "albums", label: "专辑", icon: "album", symbol: "square.stack" },
  { view: "artists", label: "艺术家", icon: "user", symbol: "person" },
  { view: "videos", label: "视频", icon: "film", symbol: "film" },
  { view: "favorites", label: "收藏", icon: "heart", symbol: "heart" },
  { view: "recent", label: "最近播放", icon: "clock", symbol: "clock" },
  { view: "listening", label: "听歌时长", icon: "chart", symbol: "chart.bar" },
];

const go = (nav: LibraryNav) => useLibrary.setState({ nav, query: "" });

/** A sidebar entry is lit for its own view and for the pages opened from it. */
const isActive = (nav: LibraryNav, v: string) =>
  nav.view === v || (nav.view === "album" && nav.from === v) || (nav.view === "artist" && v === "artists");

const newAndGo = () => void newPlaylist().then((id) => id && go({ view: "playlist", id }));
const importAndGo = () => void importFolderAsPlaylist().then((id) => id && go({ view: "playlist", id }));

function totalDuration(tracks: LibraryTrack[]) {
  const s = tracks.reduce((a, t) => a + (t.duration ?? 0), 0);
  if (!s) return "";
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h} 小时 ${m} 分钟` : `${m} 分钟`;
}

/** Joins the non-empty parts of a subtitle with Chinese commas. */
const parts = (...xs: (string | number | false | null | undefined)[]) => joinParts(xs);

/** A video keeps playing behind the library; this is the way back to it. */
function NowPlayingVideo() {
  const media = usePlayer((s) => (s.media?.kind === "video" ? s.media : null));
  const playing = usePlayer((s) => s.playing);
  if (!media) return null;
  return (
    <button className="lib-now-video" onClick={() => useUI.setState({ page: "player" })} {...tip("返回视频播放页", "⌘L")}>
      <Icon name="film" size={17} />
      <span className="grow">
        <span className="k">{playing ? "正在播放视频" : "视频已暂停"}</span>
        <span className="n">{media.meta?.title || media.name}</span>
      </span>
      <Icon name="chevronRight" size={15} />
    </button>
  );
}

function Sidebar() {
  const nav = useLibrary((s) => s.nav);
  const playlists = useLibrary((s) => s.data.playlists);
  const progress = useLibrary((s) => s.progress);
  const split = useSettings((s) => s.sidebarPlaylistsHeight);
  const neOn = useSettings((s) => s.netease.enabled);
  const localRef = useRef<HTMLDivElement>(null);
  const active = (v: string) => isActive(nav, v);
  return (
    <aside className="lib-side" data-lp="library-sidebar">
      <NowPlayingVideo />
      <div className="lib-nav">
        {NAV.map((n) => (
          <button key={n.view} className={`lib-link ${active(n.view) ? "on" : ""}`} onClick={() => go({ view: n.view })}>
            <Icon name={n.icon} size={17} />
            {n.label}
          </button>
        ))}
      </div>
      <div className="lib-group">
        <span>歌单</span>
        <div className="acts">
          <button className="icon-btn small" onClick={importAndGo} {...tip("导入文件夹为歌单")}>
            <Icon name="folderPlus" size={16} />
          </button>
          <button className="icon-btn small" onClick={newAndGo} {...tip("新建歌单")}>
            <Icon name="plus" size={16} />
          </button>
        </div>
      </div>
      <div ref={localRef} className="lib-nav lib-playlists" style={neOn && split !== null ? { flex: `0 1 ${split}px` } : undefined}>
        {playlists.map((p) => (
          <button
            key={p.id}
            className={`lib-link ${nav.view === "playlist" && nav.id === p.id ? "on" : ""}`}
            onClick={() => go({ view: "playlist", id: p.id })}
          >
            <Icon name="playlist" size={17} />
            <span className="ell" data-lp-raw>
              {p.name}
            </span>
            <span className="n">{p.items.length}</span>
          </button>
        ))}
        {!playlists.length && (
          <div className="lib-hint">
            还没有歌单。
            <button className="link" onClick={importAndGo}>
              导入文件夹为歌单
            </button>
          </div>
        )}
      </div>
      <NeteaseSidebar localRef={localRef} />
      <div className="lib-side-foot">
        {progress && (
          <div className="lib-scan">
            <div className="row">
              <span>正在扫描</span>
              <span>
                {progress.done} / {progress.total}
              </span>
            </div>
            <div className="progress-bar">
              <div style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
            </div>
          </div>
        )}
        <button className="lib-link" onClick={() => useUI.setState({ overlay: "libraryFolders" })}>
          <Icon name="folder" size={17} />
          管理文件夹
        </button>
      </div>
    </aside>
  );
}

/** Opens a menu to the right of the rail button that was clicked. */
function menuBeside(e: React.MouseEvent<HTMLElement>, items: MenuItem[]) {
  const r = e.currentTarget.getBoundingClientRect();
  openMenuAt(r.right + 10, r.top - 6, items);
}

/**
 * The sidebar folded away: a column of icons on glass, like the sidebar
 * pickers of macOS. Playlists and NetEase Cloud Music open as menus.
 */
/**
 * The collapsed sidebar's views. The selection is a lens, as in the system's
 * tab bars: at rest a soft fill under the chosen item; pressed, a lens of the
 * system's clear glass lifts under the icons, follows the pointer and, let
 * go, opens the nearest item, the fill showing on it at once.
 * The keyboard uses the buttons as usual.
 *
 * The fill and the lens move by transform only, from a spring stepped each
 * frame: React renders on press, release and when the nearest item changes,
 * never per pointer move, and the glass is made once and only shown.
 *
 * With Liquid Glass on macOS 26 the system's own pill, lens and all, is laid
 * over this one (core/nativeRail): page content can't be bent by the glass
 * WebKit draws, only by the native one.
 */
type RailGeom = { slots: { top: number; left: number; size: number }[]; lensW: number; lensH: number };

function RailNav() {
  const nav = useLibrary((s) => s.nav);
  const pill = useRef<HTMLDivElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const fill = useRef<HTMLSpanElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const [geom, setGeom] = useState<RailGeom | null>(null);
  const geomRef = useRef<RailGeom | null>(null);
  const [pressed, setPressed] = useState(false);
  const [hot, setHot] = useState(-1);
  const pointer = useRef<number | null>(null);
  const aim = useRef(0);
  const swallow = useRef(false);
  const spring = useRef({ y: 0, v: 0, to: 0, held: false, raf: 0, last: 0, placed: false });
  const active = NAV.findIndex((n) => isActive(nav, n.view));
  // With Liquid Glass on macOS 26 a native pill is laid over this one.
  useNativeRail(
    pill,
    NAV.map((n) => ({ symbol: n.symbol, label: tr(n.label) })),
    active,
    (i) => go({ view: NAV[i].view }),
  );

  const paint = (y: number) => {
    const t = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    if (fill.current) fill.current.style.transform = t;
    if (lens.current) lens.current.style.transform = t;
  };
  const step = (now: number) => {
    const s = spring.current;
    const dt = Math.min(1 / 30, Math.max(0, (now - s.last) / 1000));
    s.last = now;
    // Held: close behind the pointer. Let go: a softer spring with a little overshoot.
    const k = s.held ? 1500 : 520;
    const c = 2 * Math.sqrt(k) * (s.held ? 0.9 : 0.62);
    s.v += (k * (s.to - s.y) - c * s.v) * dt;
    s.y += s.v * dt;
    if (!s.held && Math.abs(s.to - s.y) < 0.25 && Math.abs(s.v) < 4) {
      s.y = s.to;
      s.v = 0;
      s.raf = 0;
      paint(s.y);
      return;
    }
    paint(s.y);
    s.raf = requestAnimationFrame(step);
  };
  /** Puts the fill (and the hidden lens) on an item at once. */
  const snapTo = (to: number) => {
    const s = spring.current;
    cancelAnimationFrame(s.raf);
    s.raf = 0;
    s.placed = true;
    s.to = s.y = to;
    s.v = 0;
    paint(to);
  };
  const moveTo = (to: number) => {
    const s = spring.current;
    s.to = to;
    if (!s.placed || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      s.placed = true;
      s.y = to;
      s.v = 0;
      paint(to);
      return;
    }
    if (!s.raf) {
      s.last = performance.now();
      s.raf = requestAnimationFrame(step);
    }
  };
  useEffect(() => () => cancelAnimationFrame(spring.current.raf), []);

  useLayoutEffect(() => {
    const el = pill.current;
    if (!el) return;
    const measure = () => {
      const slots = btns.current.map((b) => ({ top: b?.offsetTop ?? 0, left: b?.offsetLeft ?? 0, size: b?.offsetHeight ?? 0 }));
      // The lifted lens: wider than the pill and taller than an item, as the system's.
      const g = { slots, lensW: el.clientWidth + 8, lensH: (slots[0]?.size ?? 0) + 16 };
      geomRef.current = g;
      setGeom(g);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // At rest the fill sits on the open view (however it was opened), shown
  // there at once rather than sliding over.
  useLayoutEffect(() => {
    const g = geom;
    if (!g?.slots.length || pointer.current !== null) return;
    snapTo(g.slots[Math.max(0, active)].top);
  }, [geom, active]);

  const nearest = (top: number) => {
    const slots = geomRef.current?.slots ?? [];
    return slots.reduce((best, s, i) => (Math.abs(s.top - top) < Math.abs(slots[best].top - top) ? i : best), 0);
  };
  /** The lens's top for a pointer at clientY: between the first and last item, with a little give past them. */
  const topAt = (clientY: number) => {
    const el = pill.current!;
    const { slots } = geomRef.current!;
    const y = clientY - el.getBoundingClientRect().top - el.clientTop - slots[0].size / 2;
    const lo = slots[0].top;
    const hi = slots[slots.length - 1].top;
    const give = (d: number) => Math.min(8, d * 0.25);
    return y < lo ? lo - give(lo - y) : y > hi ? hi + give(y - hi) : y;
  };
  const follow = (top: number) => {
    aim.current = top;
    moveTo(top);
    setHot(nearest(top));
  };
  const release = (open: boolean) => {
    if (pointer.current === null) return;
    pointer.current = null;
    const i = nearest(aim.current);
    spring.current.held = false;
    setPressed(false);
    setHot(-1);
    // The click that follows the press: the view is already open.
    swallow.current = true;
    window.setTimeout(() => (swallow.current = false), 80);
    const slots = geomRef.current!.slots;
    if (open && i !== active) {
      snapTo(slots[i].top);
      go({ view: NAV[i].view });
    } else snapTo(slots[Math.max(0, active)].top);
  };

  const target = pressed ? hot : active;
  const first = geom?.slots[0];
  return (
    <div
      ref={pill}
      className={`rail-pill rail-nav ${pressed ? "pressed" : ""} ${active < 0 ? "none" : ""}`}
      onPointerDown={(e) => {
        if (e.button !== 0 || !geomRef.current?.slots.length) return;
        pointer.current = e.pointerId;
        try {
          pill.current?.setPointerCapture(e.pointerId);
        } catch {
          // A synthetic or already released pointer: follow it without capture.
        }
        spring.current.held = true;
        setPressed(true);
        // The lens lifts over the item pressed, then follows the pointer.
        follow(geomRef.current.slots[nearest(topAt(e.clientY))].top);
      }}
      onPointerMove={(e) => {
        if (pointer.current !== e.pointerId) return;
        follow(topAt(e.clientY));
      }}
      onPointerUp={(e) => pointer.current === e.pointerId && release(true)}
      onPointerCancel={(e) => pointer.current === e.pointerId && release(false)}
      onLostPointerCapture={(e) => pointer.current === e.pointerId && release(true)}
      onClickCapture={(e) => {
        if (!swallow.current) return;
        swallow.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      {first && <span ref={fill} className="rail-fill" style={{ left: first.left, width: first.size, height: first.size }} />}
      {NAV.map((n, i) => (
        <button
          key={n.view}
          ref={(b) => {
            btns.current[i] = b;
          }}
          className={`rail-btn ${i === target ? "on" : ""}`}
          onClick={() => go({ view: n.view })}
          {...tip(n.label)}
        >
          <Icon name={n.icon} size={18} />
        </button>
      ))}
      {first && geom && (
        <span
          ref={lens}
          className="rail-lens-at"
          style={{
            left: first.left + first.size / 2 - geom.lensW / 2,
            top: first.size / 2 - geom.lensH / 2,
            width: geom.lensW,
            height: geom.lensH,
          }}
        >
          <span className="rail-lens" style={{ borderRadius: Math.min(geom.lensW, geom.lensH) / 2 }} />
        </span>
      )}
    </div>
  );
}

function SidebarRail() {
  const nav = useLibrary((s) => s.nav);
  const playlists = useLibrary((s) => s.data.playlists);
  const progress = useLibrary((s) => s.progress);
  const neOn = useSettings((s) => s.netease.enabled);
  const account = useNetease((s) => s.account);
  const nePlaylists = useNetease((s) => s.playlists);
  const video = usePlayer((s) => s.media?.kind === "video");
  useEffect(() => {
    if (neOn && account === undefined) void refreshNetease();
  }, [neOn, account]);

  const playlistMenu = (): MenuItem[] => [
    ...playlists.map((p): MenuItem => ({ label: p.name, raw: true, icon: "playlist", onClick: () => go({ view: "playlist", id: p.id }) })),
    ...(playlists.length ? [sep] : []),
    { label: "新建歌单", icon: "plus", onClick: newAndGo },
    { label: "导入文件夹为歌单", icon: "folderPlus", onClick: importAndGo },
  ];
  const neteaseMenu = (): MenuItem[] => {
    if (account === null) return [{ label: "登录", icon: "user", onClick: () => useUI.setState({ overlay: "neteaseLogin" }) }];
    if (!account) return [{ label: "正在加载…", disabled: true }];
    return [
      { label: "每日推荐", icon: "sun", onClick: () => go({ view: "netease", list: "daily" }) },
      { label: "搜索", icon: "search", onClick: () => go({ view: "netease", list: "search" }) },
      ...(nePlaylists.length ? [sep] : []),
      ...nePlaylists.map(
        (p): MenuItem => ({
          label: p.liked ? "我喜欢的音乐" : p.name,
          raw: !p.liked,
          icon: p.liked ? "heart" : "playlist",
          onClick: () => go({ view: "netease", list: `pl:${p.id}` }),
        }),
      ),
      sep,
      { label: "刷新歌单", icon: "refresh", onClick: () => void refreshNetease() },
    ];
  };
  const pct = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <aside className="lib-rail" data-lp="library-rail">
      {video && (
        <div className="rail-pill">
          <button className="rail-btn now" onClick={() => useUI.setState({ page: "player" })} {...tip("返回视频播放页", "⌘L")}>
            <Icon name="film" size={18} />
          </button>
        </div>
      )}
      <RailNav />
      <div className="rail-pill">
        <button className={`rail-btn ${nav.view === "playlist" ? "on" : ""}`} onClick={(e) => menuBeside(e, playlistMenu())} {...tip("歌单")}>
          <Icon name="playlist" size={18} />
        </button>
        {neOn && (
          <button className={`rail-btn ne ${nav.view === "netease" ? "on" : ""}`} onClick={(e) => menuBeside(e, neteaseMenu())} {...tip("网易云音乐")}>
            <NeteaseLogo size={19} />
          </button>
        )}
        <span className="rail-sep" />
        <button className="rail-btn" onClick={() => useUI.setState({ overlay: "libraryFolders" })} {...tip(progress ? "正在扫描" : "管理文件夹")}>
          <Icon name="folder" size={18} />
          {progress && <span className="rail-scan" style={{ "--p": `${pct}%` } as React.CSSProperties} />}
        </button>
      </div>
    </aside>
  );
}

/**
 * Drag handle between the local playlists and the NetEase section: sets how
 * tall the local part is (double-click: back to fitting its content).
 */
function SidebarSplitter({ localRef, neRef }: { localRef: RefObject<HTMLDivElement | null>; neRef: RefObject<HTMLDivElement | null> }) {
  const [dragging, setDragging] = useState(false);
  const set = (h: number | null) => useSettings.getState().set({ sidebarPlaylistsHeight: h });
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const local = localRef.current;
    const ne = neRef.current;
    if (!local || !ne || e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    const h0 = local.offsetHeight;
    const before = local.style.flex;
    // Both parts keep at least one row.
    const max = h0 + ne.offsetHeight - 40;
    const at = (y: number) => Math.round(Math.min(max, Math.max(40, h0 + y - y0)));
    setDragging(true);
    const move = (ev: PointerEvent) => {
      local.style.flex = `0 1 ${at(ev.clientY)}px`;
      ne.style.flex = "1 1 0";
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setDragging(false);
      ne.style.flex = "";
      if (Math.abs(ev.clientY - y0) > 2) set(at(ev.clientY));
      else local.style.flex = before;
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  return (
    <div
      className={`lib-split ${dragging ? "dragging" : ""}`}
      role="separator"
      aria-orientation="horizontal"
      onPointerDown={down}
      onDoubleClick={() => set(null)}
      {...tip("拖动调整两部分的高度，双击恢复自动")}
    />
  );
}

/** The experimental NetEase Cloud Music section of the sidebar. */
function NeteaseSidebar({ localRef }: { localRef: RefObject<HTMLDivElement | null> }) {
  const enabled = useSettings((s) => s.netease.enabled);
  const split = useSettings((s) => s.sidebarPlaylistsHeight);
  const neRef = useRef<HTMLDivElement>(null);
  const account = useNetease((s) => s.account);
  const playlists = useNetease((s) => s.playlists);
  const nav = useLibrary((s) => s.nav);
  useEffect(() => {
    if (enabled && account === undefined) void refreshNetease();
  }, [enabled, account]);
  if (!enabled) return null;
  const on = (list: string) => (nav.view === "netease" && nav.list === list ? "on" : "");
  return (
    <>
      <SidebarSplitter localRef={localRef} neRef={neRef} />
      <div className="lib-group">
        <span>
          网易云音乐 <em className="ne-exp">试验</em>
        </span>
        {account && (
          <div className="acts">
            <button className="icon-btn small" onClick={() => void refreshNetease()} {...tip("刷新歌单")}>
              <Icon name="refresh" size={15} />
            </button>
          </div>
        )}
      </div>
      <div ref={neRef} className={`lib-nav lib-playlists ne-side ${split !== null ? "split" : ""}`}>
        {account === null && (
          <div className="lib-hint">
            登录后可以播放你的歌单和每日推荐。
            <button className="link" onClick={() => useUI.setState({ overlay: "neteaseLogin" })}>
              登录
            </button>
          </div>
        )}
        {account && (
          <>
            <button className={`lib-link ${on("daily")}`} onClick={() => go({ view: "netease", list: "daily" })}>
              <Icon name="sun" size={17} />
              每日推荐
            </button>
            <button className={`lib-link ${on("search")}`} onClick={() => go({ view: "netease", list: "search" })}>
              <Icon name="search" size={17} />
              搜索
            </button>
            {playlists.map((p) => (
              <button key={p.id} className={`lib-link ${on(`pl:${p.id}`)}`} onClick={() => go({ view: "netease", list: `pl:${p.id}` })}>
                <Icon name={p.liked ? "heart" : "playlist"} size={17} />
                <span className="ell" data-lp-raw={p.liked ? undefined : ""}>
                  {p.liked ? "我喜欢的音乐" : p.name}
                </span>
                <span className="n">{p.count}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </>
  );
}

function Header({
  title,
  sub,
  tracks,
  source,
  back,
  extra,
  search = true,
}: {
  title: string;
  sub?: string;
  tracks: LibraryTrack[];
  source: string;
  back?: () => void;
  extra?: React.ReactNode;
  search?: boolean;
}) {
  const query = useLibrary((s) => s.query);
  return (
    <div className="lib-head">
      <div className="lib-title">
        {back && (
          <button className="icon-btn" onClick={back} {...tip("返回")}>
            <Icon name="chevronLeft" />
          </button>
        )}
        <div style={{ minWidth: 0 }}>
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
      </div>
      <div className="lib-actions">
        {search && (
          <div className="search">
            <Icon name="search" size={15} />
            <input
              type="search"
              placeholder="搜索标题、艺术家、专辑"
              value={query}
              onChange={(e) => useLibrary.setState({ query: e.target.value })}
            />
          </div>
        )}
        {extra}
        <button className="btn primary" disabled={!tracks.length} onClick={() => playTracks(tracks, 0, source)}>
          <Icon name="play" size={15} /> 播放全部
        </button>
        <button className="btn" disabled={!tracks.length} onClick={() => shuffleTracks(tracks, source)}>
          <Icon name="shuffle" size={15} /> 随机播放
        </button>
      </div>
    </div>
  );
}

function Empty({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="lib-empty">
      <div className="ico">
        <Icon name={icon} size={30} />
      </div>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}

const addFolderBtn = (
  <button className="btn primary" onClick={() => void C.addLibraryFolderWithDialog()}>
    <Icon name="folderPlus" size={16} /> 添加文件夹
  </button>
);

function SongsView({ tracks, title, source, empty }: { tracks: LibraryTrack[]; title: string; source: string; empty: React.ReactNode }) {
  const query = useLibrary((s) => s.query);
  const shown = useMemo(() => filterTracks(tracks, query), [tracks, query]);
  return (
    <>
      <Header title={title} sub={parts(`${shown.length} 首`, totalDuration(shown))} tracks={shown} source={source} />
      {!tracks.length ? empty : shown.length ? <TrackTable tracks={shown} source={query ? `搜索“${query}”` : source} /> : <NoMatch />}
    </>
  );
}

function NoMatch() {
  return <Empty icon="search" title="没有找到匹配的结果" text="换个关键词试试" />;
}

function AlbumCard({ a, onOpen }: { a: Album; onOpen: () => void }) {
  return (
    <div className="lib-card" onClick={onOpen} onContextMenu={(e) => openAlbumMenu(e, a, onOpen)}>
      <div className="art">
        <Thumb path={a.tracks[0].path} size={256} icon="album" />
        <button
          className="card-play"
          onClick={(e) => {
            e.stopPropagation();
            playTracks(a.tracks, 0, `专辑《${a.title}》`);
          }}
          {...tip("播放专辑")}
        >
          <Icon name="play" size={18} />
        </button>
      </div>
      <div className="name" data-lp-raw data-tip={a.title}>
        {a.title}
      </div>
      <div className="meta">{a.artist || `${a.tracks.length} 首`}</div>
    </div>
  );
}

function AlbumsView({ albums }: { albums: Album[] }) {
  const query = useLibrary((s) => s.query).trim().toLowerCase();
  const shown = useMemo(
    () => (query ? albums.filter((a) => `${a.title} ${a.artist}`.toLowerCase().includes(query)) : albums),
    [albums, query],
  );
  const tracks = useMemo(() => shown.flatMap((a) => a.tracks), [shown]);
  return (
    <>
      <Header title="专辑" sub={`${shown.length} 张专辑`} tracks={tracks} source="全部专辑" />
      {!albums.length ? (
        <Empty icon="album" title="还没有专辑" text="添加含有音乐的文件夹后，会按专辑标签自动归类" action={addFolderBtn} />
      ) : shown.length ? (
        <div className="lib-grid">
          {shown.map((a) => (
            <AlbumCard key={a.key} a={a} onOpen={() => go({ view: "album", key: a.key, from: "albums" })} />
          ))}
        </div>
      ) : (
        <NoMatch />
      )}
    </>
  );
}

function AlbumDetail({ album, from }: { album: Album | undefined; from: "albums" | "artists" }) {
  const back = () => {
    if (from === "artists" && album) go({ view: "artist", name: album.artist || UNKNOWN_ARTIST });
    else go({ view: "albums" });
  };
  if (!album) return <Empty icon="album" title="专辑不存在" text="它可能已经从媒体库中移除" />;
  const source = `专辑《${album.title}》`;
  const sub = parts(album.artist, album.year && `${album.year} 年`, `${album.tracks.length} 首`, totalDuration(album.tracks));
  return (
    <>
      <div className="lib-hero">
        <button className="icon-btn back" onClick={back} {...tip("返回")}>
          <Icon name="chevronLeft" />
        </button>
        <Thumb path={album.tracks[0].path} size={256} icon="album" className="hero-art" />
        <div className="hero-info">
          <div className="kind">专辑</div>
          <h1 data-lp-raw>{album.title}</h1>
          <div className="sub">{sub}</div>
          <div className="lib-actions">
            <button className="btn primary" onClick={() => playTracks(album.tracks, 0, source)}>
              <Icon name="play" size={15} /> 播放全部
            </button>
            <button className="btn" onClick={() => shuffleTracks(album.tracks, source)}>
              <Icon name="shuffle" size={15} /> 随机播放
            </button>
            <button className="icon-btn" onClick={(e) => openAlbumMenu(e, album, () => {})} {...tip(`更多：移除专辑、移到${TRASH}等`)}>
              <Icon name="more" />
            </button>
          </div>
        </div>
      </div>
      <TrackTable tracks={album.tracks} source={source} hideAlbum sortable={false} numbered="track" />
    </>
  );
}

function initial(name: string) {
  const ch = [...name.trim()][0] ?? "?";
  return ch.toUpperCase();
}

function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)!) % 360;
  return h;
}

function ArtistsView({ artists }: { artists: Artist[] }) {
  const query = useLibrary((s) => s.query).trim().toLowerCase();
  const shown = useMemo(() => (query ? artists.filter((a) => a.name.toLowerCase().includes(query)) : artists), [artists, query]);
  const tracks = useMemo(() => shown.flatMap((a) => a.tracks), [shown]);
  return (
    <>
      <Header title="艺术家" sub={`${shown.length} 位艺术家`} tracks={tracks} source="全部艺术家" />
      {!artists.length ? (
        <Empty icon="user" title="还没有艺术家" text="添加含有音乐的文件夹后，会按艺术家标签自动归类" action={addFolderBtn} />
      ) : shown.length ? (
        <div className="lib-grid artists">
          {shown.map((a) => (
            <div key={a.name} className="lib-card artist" onClick={() => go({ view: "artist", name: a.name })}>
              <div className="avatar" style={{ "--h": hue(a.name) } as React.CSSProperties}>
                {a.name === UNKNOWN_ARTIST ? <Icon name="user" size={15} /> : initial(a.name)}
              </div>
              <div className="name" data-lp-raw data-tip={a.name}>
                {a.name}
              </div>
              <div className="meta">
                {a.albums.filter((x) => x.title !== UNKNOWN_ALBUM).length} 张专辑，{a.tracks.length} 首
              </div>
            </div>
          ))}
        </div>
      ) : (
        <NoMatch />
      )}
    </>
  );
}

function ArtistDetail({ artist }: { artist: Artist | undefined }) {
  const query = useLibrary((s) => s.query);
  const shown = useMemo(() => (artist ? filterTracks(artist.tracks, query) : []), [artist, query]);
  if (!artist) return <Empty icon="user" title="艺术家不存在" text="可能已经从媒体库中移除" />;
  const source = `艺术家 ${artist.name}`;
  const albums = artist.albums.filter((a) => a.title !== UNKNOWN_ALBUM);
  return (
    <>
      <Header
        title={artist.name}
        sub={parts(`${albums.length} 张专辑`, `${artist.tracks.length} 首`, totalDuration(artist.tracks))}
        tracks={shown}
        source={source}
        back={() => go({ view: "artists" })}
      />
      <div className="lib-scroll">
        {albums.length > 0 && !query && (
          <div className="lib-grid compact">
            {albums.map((a) => (
              <AlbumCard key={a.key} a={a} onOpen={() => go({ view: "album", key: a.key, from: "artists" })} />
            ))}
          </div>
        )}
      </div>
      <TrackTable tracks={shown} source={source} />
    </>
  );
}

function VideosView({ videos }: { videos: LibraryTrack[] }) {
  const query = useLibrary((s) => s.query);
  const shown = useMemo(() => filterTracks(videos, query), [videos, query]);
  const current = usePlayer((s) => s.media?.path);
  const source = query ? `搜索“${query}”` : "全部视频";
  return (
    <>
      <Header title="视频" sub={parts(`${shown.length} 个视频`, totalDuration(shown))} tracks={shown} source={source} />
      {!videos.length ? (
        <Empty icon="film" title="还没有视频" text="添加含有视频的文件夹，或把视频拖到这里" action={addFolderBtn} />
      ) : shown.length ? (
        <div className="lib-grid videos">
          {shown.map((v, i) => (
            <div
              key={v.path}
              className={`lib-card video ${v.path === current ? "current" : ""}`}
              onClick={() => playTracks(shown, i, source)}
              onContextMenu={(e) => openTrackMenu(e, v, { queue: shown, source })}
            >
              <div className="art wide">
                <Thumb path={v.path} size={256} icon="film" />
                {v.duration ? <span className="badge-dur">{formatTime(v.duration)}</span> : null}
              </div>
              <div className="name" data-lp-raw data-tip={stem(v.path)}>
                {v.title || stem(v.path)}
              </div>
              <div className="meta">{v.width && v.height ? `${v.width} × ${v.height}` : "分辨率未知"}</div>
            </div>
          ))}
        </div>
      ) : (
        <NoMatch />
      )}
    </>
  );
}

/** A NetEase list: daily recommendations, search results or a playlist. */
function NeteaseView({ list }: { list: string }) {
  const entry = useNetease((s) => s.lists[list]);
  const playlists = useNetease((s) => s.playlists);
  const account = useNetease((s) => s.account);
  const searched = useNetease((s) => s.searchQuery);
  const query = useLibrary((s) => s.query);
  const [input, setInput] = useState(searched);
  const isSearch = list === "search";
  useEffect(() => {
    if (account && !isSearch) loadNeteaseList(list);
  }, [list, account, isSearch]);
  const tracks = entry?.tracks ?? [];
  const shown = useMemo(() => (isSearch ? tracks : filterTracks(tracks, query)), [tracks, query, isSearch]);
  if (account === null) {
    return (
      <Empty
        icon="music"
        title="没有登录网易云音乐"
        text="登录后可以播放你的歌单、我喜欢的音乐和每日推荐"
        action={
          <button className="btn primary" onClick={() => useUI.setState({ overlay: "neteaseLogin" })}>
            登录
          </button>
        }
      />
    );
  }
  const pl = list.startsWith("pl:") ? playlists.find((p) => `pl:${p.id}` === list) : undefined;
  const title = list === "daily" ? "每日推荐" : isSearch ? "搜索网易云音乐" : pl ? (pl.liked ? "我喜欢的音乐" : pl.name) : "歌单";
  const source = `网易云音乐 ${isSearch ? `搜索“${searched}”` : title}`;
  const searchBox = isSearch && (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        searchNetease(input);
      }}
    >
      <Icon name="search" size={15} />
      <input type="search" autoFocus placeholder="歌名、歌手、专辑，按回车搜索" value={input} onChange={(e) => setInput(e.target.value)} />
    </form>
  );
  const sub = entry?.loading ? "正在加载…" : parts(tracks.length && `${tracks.length} 首`, totalDuration(tracks));
  return (
    <>
      <Header
        title={title}
        sub={sub || undefined}
        tracks={shown.filter((t) => !t.unavailable)}
        source={source}
        search={!isSearch}
        extra={
          <>
            {searchBox}
            {!isSearch && (
              <button className="icon-btn" disabled={entry?.loading} onClick={() => loadNeteaseList(list, true)} {...tip("刷新")}>
                <Icon name="refresh" />
              </button>
            )}
          </>
        }
      />
      {entry?.error ? (
        <Empty
          icon="warning"
          title="加载失败"
          text={entry.error}
          action={
            <button className="btn" onClick={() => (isSearch ? searchNetease(searched) : loadNeteaseList(list, true))}>
              重试
            </button>
          }
        />
      ) : !tracks.length ? (
        entry?.loading ? (
          <Empty icon="music" title="正在加载…" text="" />
        ) : isSearch ? (
          <Empty icon="search" title={searched ? "没有找到相关歌曲" : "搜索网易云音乐"} text={searched ? "换个关键词试试" : "输入歌名、歌手或专辑，按回车搜索"} />
        ) : (
          <Empty icon="playlist" title="这里还没有歌曲" text="" />
        )
      ) : shown.length ? (
        <TrackTable tracks={shown} source={source} sortable={!isSearch} />
      ) : (
        <NoMatch />
      )}
    </>
  );
}

function PlaylistView({ id }: { id: string }) {
  const data = useLibrary((s) => s.data);
  const query = useLibrary((s) => s.query);
  const pl = data.playlists.find((p) => p.id === id);
  const tracks = useMemo(() => playlistTracks(data, id), [data, id]);
  const shown = useMemo(() => filterTracks(tracks, query), [tracks, query]);
  if (!pl) return <Empty icon="playlist" title="歌单不存在" text="它可能已被删除" />;
  const source = `歌单 ${pl.name}`;
  return (
    <>
      <Header
        title={pl.name}
        sub={parts(`${tracks.length} 首`, totalDuration(tracks))}
        tracks={shown}
        source={source}
        extra={
          <>
            <button className="icon-btn" onClick={() => void renamePlaylist(id)} {...tip("重命名歌单")}>
              <Icon name="edit" />
            </button>
            <button className="icon-btn" onClick={() => void deletePlaylist(id)} {...tip("删除歌单")}>
              <Icon name="trash" />
            </button>
          </>
        }
      />
      {!tracks.length ? (
        <Empty icon="playlist" title="歌单是空的" text="在歌曲上点右键，选择“添加到歌单”" />
      ) : shown.length ? (
        <TrackTable tracks={shown} source={source} playlistId={query ? undefined : id} sortable={!!query} />
      ) : (
        <NoMatch />
      )}
    </>
  );
}

export function LibraryPage() {
  const data = useLibrary((s) => s.data);
  const loaded = useLibrary((s) => s.loaded);
  const nav = useLibrary((s) => s.nav);
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const d = useMemo(() => derive(data), [data]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "Escape" && !useUI.getState().overlay && !document.querySelector(".popover, .ctx-menu") && t?.tagName !== "INPUT") {
        useUI.setState({ page: "player" });
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const libraryEmpty = loaded && !data.tracks.length;
  const emptyAll = (
    <Empty
      icon="library"
      title="媒体库还是空的"
      text="添加你的音乐或视频文件夹（会包含所有子文件夹），也可以直接把文件、文件夹拖到这里。播放过的文件也会自动记录在媒体库中。"
      action={addFolderBtn}
    />
  );

  let body: React.ReactNode;
  switch (nav.view) {
    case "songs":
      body = <SongsView tracks={d.songs} title="歌曲" source="全部歌曲" empty={emptyAll} />;
      break;
    case "favorites":
      body = (
        <SongsView
          tracks={d.favorites}
          title="收藏"
          source="我的收藏"
          empty={<Empty icon="heart" title="还没有收藏" text="点歌曲右侧的心形，或在播放栏点心形收藏正在播放的内容" />}
        />
      );
      break;
    case "recent":
      body = <SongsView tracks={d.recent} title="最近播放" source="最近播放" empty={<Empty icon="clock" title="还没有播放记录" text="播放过的歌曲和视频会出现在这里" />} />;
      break;
    case "listening":
      body = <ListeningView />;
      break;
    case "albums":
      body = <AlbumsView albums={d.albums} />;
      break;
    case "album":
      body = <AlbumDetail album={d.albums.find((a) => a.key === nav.key)} from={nav.from} />;
      break;
    case "artists":
      body = <ArtistsView artists={d.artists} />;
      break;
    case "artist":
      body = <ArtistDetail artist={d.artists.find((a) => a.name === nav.name)} />;
      break;
    case "videos":
      body = <VideosView videos={d.videos} />;
      break;
    case "playlist":
      body = <PlaylistView id={nav.id} />;
      break;
    case "netease":
      body = <NeteaseView list={nav.list} />;
      break;
  }

  return (
    <div className={`library-page ${collapsed ? "collapsed" : ""}`} data-lp="library">
      {collapsed ? <SidebarRail /> : <Sidebar />}
      <section className="lib-main panel" data-lp="library-main">
        {libraryEmpty && nav.view !== "playlist" && nav.view !== "netease" && nav.view !== "listening" ? (
          <>
            <Header title="媒体库" tracks={[]} source="" search={false} />
            {emptyAll}
          </>
        ) : (
          body
        )}
      </section>
    </div>
  );
}
