import { useEffect, useState } from "react";
import * as C from "../core/controller";
import { describeCode, PREVIEWS, timeLabel } from "../core/weather/scene";
import { refreshWeather } from "../core/weather/service";
import { api, isTauri, localFileUrl, pickBrowserFiles, type CityHit, type FileAssociations } from "../lib/ipc";
import { useWeather } from "../stores/weather";
import { confirmDialog } from "../lib/confirm";
import { formatBytes } from "../lib/format";
import { neteaseLogout, refreshNetease, useNetease } from "../stores/netease";
import { NETEASE_QUALITIES, type NeteaseQuality } from "../stores/settings";
import { toast, useUI, type UIState } from "../stores/player";
import { activeLayout, setActiveLayout, useLayouts } from "../stores/layout";
import { BUILTIN_LAYOUTS } from "../layout/model";
import { editActiveLayout } from "../layout/LayoutEditor";
import { ACCENT_PRESETS, defaultSettings, useSettings, LYRIC_SIZE_MAX, LYRIC_SIZE_MIN } from "../stores/settings";
import { ColorChoices } from "./ColorChoices";
import { Icon, type IconName } from "./Icon";
import { AsrOptions, ModelManager } from "./ModelManager";
import { LanSettings } from "./LanSettings";
import { PluginSettings } from "./PluginSettings";
import { Row, Seg, Switch } from "./SettingsControls";
import { tip } from "./Tooltip";
import { useSeason, useWeatherScene } from "../hooks";
import { SEASON_LABELS } from "../core/season";
import { UpdateSettings } from "./UpdateSettings";
import { useGlass } from "../core/glass";
import { isWindows, keys, TRAY } from "../lib/platform";
import { LANGS, locale, systemLang, type LangSetting } from "../i18n";
import { loadFont, UI_FONT_FAMILY } from "../lib/uiFont";

type Tab = UIState["settingsTab"];

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "appearance", label: "外观", icon: "image" },
  { id: "playback", label: "播放", icon: "play" },
  { id: "lyrics", label: "歌词", icon: "lyrics" },
  { id: "asr", label: "歌词识别", icon: "sparkles" },
  { id: "netease", label: "网易云音乐", icon: "cloud" },
  { id: "lan", label: "局域网同步", icon: "devices" },
  { id: "plugins", label: "插件", icon: "puzzle" },
  { id: "shortcuts", label: "快捷键", icon: "keyboard" },
  { id: "about", label: "关于", icon: "info" },
];

function CitySearch({ onPick }: { onPick: (c: CityHit) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CityHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setHits(null);
      return;
    }
    let live = true;
    const t = window.setTimeout(() => {
      setBusy(true);
      api
        .weatherSearch(query)
        .then((h) => live && (setHits(h), setErr(null)))
        .catch((e) => live && setErr(String(e)))
        .finally(() => live && setBusy(false));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <div className="city-search">
      <input type="text" placeholder="输入城市名，例如 杭州" value={q} onChange={(e) => setQ(e.target.value)} />
      {(busy || err || hits) && (
        <div className="city-hits">
          {busy && <div className="muted">正在搜索…</div>}
          {err && <div className="muted">搜索失败：{err}</div>}
          {!busy && hits && !hits.length && <div className="muted">没有找到这个城市</div>}
          {!busy &&
            hits?.map((h) => (
              <button
                key={`${h.lat},${h.lon}`}
                className="city-hit"
                onClick={() => {
                  onPick(h);
                  setQ("");
                }}
              >
                <b>{h.name}</b>
                <span>{h.region}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function WeatherOptions() {
  const w = useSettings((s) => s.weather);
  const setWeather = useSettings((s) => s.setWeather);
  const report = useWeather((s) => s.report);
  const place = useWeather((s) => s.place);
  const status = useWeather((s) => s.status);
  const error = useWeather((s) => s.error);
  const preview = useWeather((s) => s.preview);
  const scene = useWeatherScene();
  const busy = status === "locating" || status === "loading";
  const time = (sec: number) => new Date(sec * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  let state: string;
  if (status === "locating") state = "正在定位…";
  else if (status === "loading") state = "正在获取天气…";
  else if (status === "error") state = `获取失败：${error}`;
  else if (report) state = `${report.place}，${describeCode(report.code).label}，${Math.round(report.temperature)}°，${timeLabel(scene.time.phase)}，更新于 ${time(report.fetchedAt)}`;
  else state = "还没有天气数据";
  const autoNote =
    w.source === "auto" && place
      ? place.source === "gps"
        ? "已使用系统定位"
        : isWindows
          ? "已使用网络大致位置，不准确时可以指定城市"
          : `${place.note ? `${place.note}，` : ""}已改用网络大致位置。可在 系统设置 > 隐私与安全性 > 定位服务 中允许 LightPlayer`
      : null;
  return (
    <>
      <h3>天气</h3>
      <Row label="位置" hint={w.source === "city" ? (w.city ? `已选择：${w.city.name}` : "请搜索并选择一个城市") : autoNote ?? (isWindows ? "使用网络大致位置" : "使用系统定位服务；无法定位时改用网络大致位置")}>
        <Seg value={w.source} options={[["auto", "自动定位"], ["city", "指定城市"]]} onChange={(source) => setWeather({ source })} />
      </Row>
      {w.source === "city" && (
        <Row label="搜索城市">
          <CitySearch onPick={(c) => setWeather({ city: { name: c.name, lat: c.lat, lon: c.lon } })} />
        </Row>
      )}
      <Row label="当前天气" hint={state}>
        <button className="btn" disabled={busy} onClick={() => void refreshWeather(true)}>
          <Icon name="refresh" size={14} /> 刷新
        </button>
      </Row>
      <Row label="动态效果" hint="雨、雪、冰雹、云和闪电的动画，雨雪会落在播放栏等界面元素上；关闭后只显示静态天空">
        <Switch on={w.motion} onChange={(motion) => setWeather({ motion })} />
      </Row>
      <Row label="主题色跟随时段" hint="破晓、日出、上午、中午、下午、傍晚、日落、夜晚、午夜各有一种主题色，随时间平滑变化；开启后不使用上方选择的主题色">
        <Switch on={w.timeAccent} onChange={(timeAccent) => setWeather({ timeAccent })} />
      </Row>
      <Row label="效果预览" hint="临时查看其他天气或时段的效果，不会保存">
        <select value={preview ?? ""} onChange={(e) => useWeather.setState({ preview: e.target.value || null })}>
          <option value="">实时天气</option>
          <optgroup label="天气">
            {PREVIEWS.filter((p) => p.group === "weather").map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="时段">
            {PREVIEWS.filter((p) => p.group === "time").map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
        </select>
      </Row>
      <p className="note">天气数据来自 Open-Meteo，地名来自 BigDataCloud，都无需账号；位置只用于查询天气，不会保存到别处。</p>
    </>
  );
}

/** The interface font: any font file; what it lacks comes from the system's fonts. */
function FontRow() {
  const font = useSettings((s) => s.uiFont);
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    let chosen: { path: string; name: string } | null = null;
    if (!isTauri) {
      const [p] = await pickBrowserFiles("", false);
      if (p) chosen = { path: p, name: p.slice(9).replace(/\.[^.]+$/, "") };
    } else {
      const { open } = await import("../lib/dialog");
      // No filter: any font format may be chosen.
      const res = await open({ multiple: false, title: "选择字体文件" });
      if (typeof res !== "string") return;
      setBusy(true);
      try {
        chosen = await api.importFont(res);
      } catch (e) {
        toast(String(e instanceof Error ? e.message : e), "error");
      }
    }
    if (chosen && !(await loadFont(chosen.path))) {
      toast("无法使用这个字体文件：格式不受支持，或文件已损坏", "error", 6000);
      chosen = null;
    }
    setBusy(false);
    if (chosen) useSettings.getState().set({ uiFont: chosen });
  };
  return (
    <Row label="界面字体" hint="可以使用任意字体文件。字体里没有的字（比如英文字体里的中文）会用系统字体显示">
      {font ? (
        <span className="font-name" data-lp-raw style={{ fontFamily: `"${UI_FONT_FAMILY}", var(--font-fallback)` }}>
          {font.name}
        </span>
      ) : (
        <span className="font-name">系统默认</span>
      )}
      <button className="btn" onClick={pick} disabled={busy}>
        选择字体…
      </button>
      {font && (
        <button className="btn ghost" onClick={() => useSettings.getState().set({ uiFont: null })}>
          恢复默认
        </button>
      )}
    </Row>
  );
}

/** macOS: the system's own Liquid Glass on the sidebar, toolbar and controls. */
function GlassRow() {
  const on = useSettings((s) => s.liquidGlass);
  const state = useGlass((g) => g.state);
  const hint =
    state === "native"
      ? "侧栏、工具栏和设置中的按钮使用系统原生的 Liquid Glass 材质"
      : state === "unavailable"
        ? "需要 macOS 26 或更高版本，当前系统不支持，已使用普通毛玻璃效果"
        : "需要 macOS 26 或更高版本";
  return (
    <Row label="原生 Liquid Glass 效果" hint={hint}>
      <Switch on={on} onChange={(liquidGlass) => useSettings.getState().set({ liquidGlass })} />
    </Row>
  );
}

function Appearance() {
  const s = useSettings();
  const weather = s.theme === "weather";
  const season = useSeason();
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (s.background.path) localFileUrl(s.background.path).then(setPreview);
    else setPreview(null);
  }, [s.background.path]);

  const pickBackground = async () => {
    if (!isTauri) {
      const [p] = await pickBrowserFiles("image/*", false);
      if (p) s.setBackground({ path: p });
      return;
    }
    const { open } = await import("../lib/dialog");
    const res = await open({ multiple: false, filters: [{ name: "图片", extensions: ["jpg", "jpeg", "png", "webp", "gif", "heic", "bmp"] }] });
    if (typeof res === "string") {
      const stored = await api.importBackground(res).catch(() => res);
      s.setBackground({ path: stored });
    }
  };

  return (
    <>
      <Row label="语言" hint="界面文字的语言；歌词、歌名等内容不会翻译">
        <select value={s.language} onChange={(e) => s.set({ language: e.target.value as LangSetting })}>
          <option value="auto">跟随系统（{LANGS.find((l) => l.id === systemLang())?.name}）</option>
          {LANGS.map((l) => (
            <option key={l.id} value={l.id} data-lp-raw>
              {l.name}
            </option>
          ))}
        </select>
      </Row>
      <FontRow />
      <h3>主题</h3>
      <Row label="外观模式">
        <Seg
          value={s.theme}
          options={[["system", "跟随系统"], ["light", "浅色"], ["dark", "深色"], ["weather", "天气"]]}
          onChange={(theme) => s.set({ theme })}
        />
      </Row>
      <Row label="季节主题" hint="随季节变化的景色和配色。“自动”按当前日期选择季节">
        <Seg
          value={s.theme}
          options={[["season", "自动"], ["spring", "春"], ["summer", "夏"], ["autumn", "秋"], ["winter", "冬"]]}
          onChange={(theme) => s.set({ theme })}
        />
      </Row>
      {s.theme === "season" && season && (
        <>
          <Row label="当前季节">
            <span className="season-now">{SEASON_LABELS[season]}</span>
          </Row>
          <Row label="南半球" hint="季节与北半球相反">
            <Switch on={s.season.southern} onChange={(southern) => s.set({ season: { ...s.season, southern } })} />
          </Row>
        </>
      )}
      {season && (
        <Row label="飘落动画" hint="花瓣、落叶和雪花">
          <Switch on={s.season.motion} onChange={(motion) => s.set({ season: { ...s.season, motion } })} />
        </Row>
      )}
      <Row label="播放器样式" hint="Flow：仿早年 Coverflow 的封面墙，左右翻看播放列表">
        <Seg value={s.playerStyle} options={[["classic", "经典"], ["flow", "Flow"]]} onChange={(playerStyle) => s.set({ playerStyle })} />
      </Row>
      {s.playerStyle === "classic" && <LayoutRow />}
      {!isWindows && <GlassRow />}
      <Row label="主题色" hint="用于按钮、进度条、高亮歌词等">
        <div className="swatches">
          {ACCENT_PRESETS.map((c) => (
            <button key={c} className={`swatch ${s.accent === c && !s.dynamicAccent ? "on" : ""}`} style={{ background: c }} onClick={() => s.set({ accent: c, dynamicAccent: false })} />
          ))}
          <input type="color" value={s.accent} onChange={(e) => s.set({ accent: e.target.value, dynamicAccent: false })} title="自定义颜色" />
        </div>
      </Row>
      <Row label="随封面变色" hint="自动从当前歌曲封面中提取主题色">
        <Switch on={s.dynamicAccent} onChange={(dynamicAccent) => s.set({ dynamicAccent })} />
      </Row>

      {weather && <WeatherOptions />}

      <h3>背景</h3>
      {weather && <p className="note">天气主题下由实时天气效果作为背景，以下设置在切换回其他主题后生效。</p>}
      {season && <p className="note">季节主题下由季节景色作为背景，主题色也随季节变化；以下设置在切换回其他主题后生效。</p>}
      <Row label="自定义背景图片" hint="图片会复制到应用数据目录">
        <div className="bg-preview" style={preview ? { backgroundImage: `url("${preview}")` } : undefined} />
        <button className="btn" onClick={pickBackground}>
          选择图片…
        </button>
        {s.background.path && (
          <button className="btn ghost" onClick={() => s.setBackground({ path: null })}>
            移除
          </button>
        )}
      </Row>
      <Row label="背景模糊" hint={`${s.background.blur}px`}>
        <input type="range" min={0} max={40} value={s.background.blur} onChange={(e) => s.setBackground({ blur: +e.target.value })} />
      </Row>
      <Row label="背景遮罩" hint={`${Math.round(s.background.dim * 100)}%，让文字更清晰`}>
        <input type="range" min={0} max={0.9} step={0.05} value={s.background.dim} onChange={(e) => s.setBackground({ dim: +e.target.value })} />
      </Row>
      <Row label="背景填充方式">
        <Seg value={s.background.fit} options={[["cover", "填充"], ["contain", "适应"], ["tile", "平铺"]]} onChange={(fit) => s.setBackground({ fit })} />
      </Row>
      <Row label="播放音乐时使用封面作为背景" hint="未设置自定义背景时生效">
        <Switch on={s.coverBackground} onChange={(coverBackground) => s.set({ coverBackground })} />
      </Row>
    </>
  );
}

/** "Open with LightPlayer by default" for audio and video (macOS; Windows only links to its settings). */
function DefaultPlayer() {
  const [st, setSt] = useState<FileAssociations | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => void api.fileAssociations().then((r) => setSt(r ?? null), () => setSt(null));
  useEffect(refresh, []);
  if (isWindows && isTauri) return <WindowsDefaultApps />;
  if (!st?.supported) return null;
  const count = (k: FileAssociations["audio"]) => `${k.ours.length}/${k.ours.length + k.others.length}`;
  const done = !st.audio.others.length && !st.video.others.length;
  const apply = async () => {
    setBusy(true);
    try {
      const failed = await api.setFileAssociations(true, true);
      if (failed.length) toast(`部分格式未能设置：${failed.join("，")}`, "error", 6000);
      else toast("已设为默认播放器，双击音频或视频文件会直接用 LightPlayer 播放", "success");
    } catch (e) {
      toast(`设置失败：${String(e)}`, "error");
    } finally {
      setBusy(false);
      refresh();
    }
  };
  return (
    <>
      <h3>文件关联</h3>
      <Row
        label="设为默认播放器"
        hint={`双击 mp3、flac、mp4、mkv 等音频和视频文件时直接用 LightPlayer 播放。目前默认用 LightPlayer 打开的格式：音频 ${count(st.audio)}，视频 ${count(st.video)}`}
      >
        <button className="btn" disabled={busy} onClick={() => void apply()}>
          {busy ? "正在设置…" : done ? "重新设置" : "一键设置"}
        </button>
      </Row>
    </>
  );
}

/** Windows lets only the user pick default apps, in its own settings. */
function WindowsDefaultApps() {
  const open = async () => {
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl("ms-settings:defaultapps");
    } catch (e) {
      toast(`无法打开系统设置：${String(e)}`, "error");
    }
  };
  return (
    <>
      <h3>文件关联</h3>
      <Row
        label="设为默认播放器"
        hint="Windows 只允许在系统设置中更改默认应用：在“默认应用”中搜索 LightPlayer，或在文件上右键选择“打开方式 > 选择其他应用”并勾选“始终使用此应用”"
      >
        <button className="btn" onClick={() => void open()}>
          打开系统设置
        </button>
      </Row>
    </>
  );
}

function Playback() {
  const s = useSettings();
  return (
    <>
      <h3>跳转</h3>
      <Row label="方向键 ← → 步长">
        <Seg value={s.seekStep} options={[[3, "3 秒"], [5, "5 秒"], [10, "10 秒"]]} onChange={(seekStep) => s.set({ seekStep })} />
      </Row>
      <Row label="快进 / 快退按钮步长" hint="也可以用 J / L 键">
        <Seg value={s.jumpStep} options={[[10, "10 秒"], [15, "15 秒"], [30, "30 秒"]]} onChange={(jumpStep) => s.set({ jumpStep })} />
      </Row>
      <h3>连续播放</h3>
      <Row label="音乐播完后自动播放下一首" hint="“单曲循环”模式下总是重复当前这首">
        <Switch on={s.autoNextAudio} onChange={(autoNextAudio) => s.set({ autoNextAudio })} />
      </Row>
      <Row label="视频播完后自动播放下一个" hint="默认播完当前视频就停下">
        <Switch on={s.autoNextVideo} onChange={(autoNextVideo) => s.set({ autoNextVideo })} />
      </Row>
      <h3>媒体库</h3>
      <Row label="启动时自动刷新媒体库" hint="检查已添加文件夹中新增、修改或删除的文件">
        <Switch on={s.libraryAutoRescan} onChange={(libraryAutoRescan) => s.set({ libraryAutoRescan })} />
      </Row>
      <Row label="自动记录播放过的文件" hint="不在媒体库文件夹里的文件，播放后也会出现在媒体库中">
        <Switch on={s.libraryRecordPlays} onChange={(libraryRecordPlays) => s.set({ libraryRecordPlays })} />
      </Row>
      <Row label="管理媒体库文件夹">
        <button className="btn" onClick={() => useUI.setState({ overlay: "libraryFolders" })}>
          打开
        </button>
      </Row>
      <DefaultPlayer />
      <h3>{isWindows ? "后台与通知区域" : "后台与菜单栏"}</h3>
      <Row label="关闭窗口后继续在后台播放" hint={
          isWindows
            ? "点窗口右上角的关闭按钮只会隐藏窗口；单击任务栏右侧通知区域中的 LightPlayer 图标可以重新打开，右键图标选择“退出”才会完全退出"
            : "点窗口左上角的红色按钮只会隐藏窗口；用顶部菜单栏图标或程序坞可以重新打开，从菜单栏图标选择“退出”才会完全退出"
        }>
        <Switch on={s.runInBackground} onChange={(runInBackground) => s.set({ runInBackground })} />
      </Row>
      <Row label="关闭窗口后视频也继续播放" hint="默认关闭窗口时暂停视频，音乐照常在后台播放">
        <Switch on={s.videoInBackground} onChange={(videoInBackground) => s.set({ videoInBackground })} />
      </Row>
      {!isWindows && (
        <Row label="在菜单栏图标旁显示歌名">
          <Switch on={s.trayShowTitle} onChange={(trayShowTitle) => s.set({ trayShowTitle })} />
        </Row>
      )}

      <h3>隐私</h3>
      <Row
        label="无痕播放模式"
        hint={`开启后，播放的内容不会出现在最近播放中，不记录播放次数和播放位置，不会自动加入媒体库；系统的“正在播放”和菜单栏不显示歌名、歌手和封面；关闭时清除期间的搜索词、播放顺序记录和为文件保存的歌词偏移。也可以按 ${keys("⇧⌘N")} 或在${TRAY}中切换`}
      >
        <Switch on={s.privateMode} onChange={(on) => C.setPrivateMode(on)} />
      </Row>

      <h3>其他</h3>
      <Row label="断点续播" hint="时长超过 10 分钟的视频/有声书会记住上次播放位置">
        <Switch on={s.resume} onChange={(resume) => s.set({ resume })} />
      </Row>
      <Row label="清除最近播放记录">
        <button className="btn" onClick={() => s.set({ recent: [], positions: {} })}>
          清除
        </button>
      </Row>
    </>
  );
}

/** Experimental NetEase Cloud Music connection. */
function NeteaseSettings() {
  const s = useSettings();
  const account = useNetease((st) => st.account);
  const ne = s.netease;
  useEffect(() => {
    if (ne.enabled && account === undefined) void refreshNetease();
  }, [ne.enabled, account]);
  const enable = async (on: boolean) => {
    if (on) {
      const ok = await confirmDialog(
        "这是试验性功能：它使用网易云音乐网页版的非官方接口，随时可能失效；使用第三方客户端也违反网易云音乐的用户协议，你的账号存在被限制的风险。\n\n会员歌曲只有会员账号才能完整播放，LightPlayer 不会下载或破解任何歌曲。\n\n仍要开启吗？",
        "开启网易云音乐（试验性）",
      );
      if (!ok) return;
    }
    s.set({ netease: { ...ne, enabled: on } });
  };
  return (
    <>
      <h3>网易云音乐（试验性）</h3>
      <Row label="在媒体库中显示网易云音乐" hint="登录后可以在媒体库侧栏播放你的歌单、我喜欢的音乐和每日推荐，也可以搜索歌曲。使用非官方接口，随时可能失效">
        <Switch on={ne.enabled} onChange={(on) => void enable(on)} />
      </Row>
      {ne.enabled && (
        <>
          <Row label="账号" hint={account ? `${account.nickname}${account.vip ? "（会员）" : ""}` : account === null ? "还没有登录" : "正在检查…"}>
            {account ? (
              <button className="btn" onClick={() => void neteaseLogout()}>
                退出登录
              </button>
            ) : (
              <button className="btn primary" onClick={() => useUI.setState({ overlay: "neteaseLogin" })}>
                登录
              </button>
            )}
          </Row>
          <Row label="音质" hint="无损和 Hi-Res 需要会员。播放时也可以在播放栏中切换">
            <Seg<NeteaseQuality>
              value={ne.quality}
              options={NETEASE_QUALITIES}
              onChange={(quality) => void C.setNeteaseQuality(quality)}
            />
          </Row>
        </>
      )}
    </>
  );
}

function LyricsSettings() {
  const s = useSettings();
  return (
    <>
      <h3>显示</h3>
      <Row label="歌词字号" hint={`${s.lyricFontSize}px`}>
        <input type="range" min={LYRIC_SIZE_MIN} max={LYRIC_SIZE_MAX} value={s.lyricFontSize} onChange={(e) => s.set({ lyricFontSize: +e.target.value })} />
      </Row>
      <Row label="对齐方式">
        <Seg value={s.lyricAlign} options={[["center", "居中"], ["left", "左对齐"]]} onChange={(lyricAlign) => s.set({ lyricAlign })} />
      </Row>
      <Row label="显示翻译" hint="同一时间点的第二行歌词作为翻译显示">
        <Switch on={s.showTranslation} onChange={(showTranslation) => s.set({ showTranslation })} />
      </Row>
      <Row label="当前歌词高亮颜色" hint="歌词页中正在唱的那一行">
        <ColorChoices value={s.lyricHighlight} onChange={(lyricHighlight) => s.set({ lyricHighlight })} allowDefault="跟随主题色" />
      </Row>
      <Row label="逐字高亮（卡拉 OK）" hint="歌词包含逐字时间时生效">
        <Switch on={s.karaoke} onChange={(karaoke) => s.set({ karaoke })} />
      </Row>
      <h3>打标</h3>
      <Row label="反应补偿" hint={`打点时自动提前 ${s.tapCompensation.toFixed(2)} 秒，抵消按键反应时间`}>
        <input type="range" min={0} max={0.5} step={0.05} value={s.tapCompensation} onChange={(e) => s.set({ tapCompensation: +e.target.value })} />
      </Row>
    </>
  );
}

const SHORTCUTS: [string, string][] = [
  ["空格", "播放 / 暂停"],
  ["← / →", "后退 / 前进（可在“播放”中设置步长）"],
  ["J / L", "后退 / 前进 15 秒"],
  ["↑ / ↓", "音量 + / −"],
  ["M", "静音"],
  ["⌘← / ⌘→", "上一曲 / 下一曲"],
  ["⌘O", "打开文件"],
  ["⌘L", "媒体库"],
  ["⌥⌘S", "显示或隐藏媒体库侧栏"],
  ["⌘,", "设置"],
  ["⇧⌘N", "开启 / 关闭无痕播放"],
  ["⌥⇧⌘P", "插件安全模式（临时停用所有插件）"],
  ["Y", "打开歌词页"],
  ["C", "网易云评论（仅网易云歌曲）"],
  ["E", "歌词编辑器"],
  ["⌘+ / ⌘− / ⌘0", "歌词字号放大 / 缩小 / 恢复"],
  ["I", "视频详细信息"],
  ["F", "全屏（视频）"],
  ["S", "视频截图"],
  [", / .", "逐帧后退 / 前进（视频暂停时）"],
  ["[ / ]", "减速 / 加速"],
  ["A", "A-B 循环"],
  ["Esc", "返回 / 关闭 / 退出全屏"],
];

function Shortcuts() {
  return (
    <div className="kbd-list">
      {SHORTCUTS.map(([k, d]) => (
        <div key={k} style={{ display: "contents" }}>
          <kbd>{keys(k)}</kbd>
          <span>{d}</span>
        </div>
      ))}
    </div>
  );
}

const CACHE_LIMITS = [0, 512, 1024, 2048, 5120, 10240];

function CacheRow() {
  const limit = useSettings((st) => st.cacheLimitMB);
  const autoOptimize = useSettings((st) => st.autoOptimize);
  const [bytes, setBytes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api.cacheSize().then(setBytes, () => setBytes(null));
  }, []);
  const clear = async () => {
    setBusy(true);
    try {
      const freed = await C.clearCache();
      toast(freed > 0 ? `已删除缓存文件，释放了 ${formatBytes(freed)}` : "没有可以删除的缓存文件", "success");
      setBytes(await api.cacheSize());
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <h3>存储</h3>
      <Row label={`缓存文件${bytes === null ? "" : `：${bytes ? formatBytes(bytes) : "0 B"}`}`} hint="转码后的音频副本和封面缩略图，需要时会重新生成；不会删除歌词、模型、媒体库和设置">
        <button className="btn" disabled={busy || bytes === 0} onClick={() => void clear()}>
          {busy ? "正在删除…" : "删除缓存"}
        </button>
      </Row>
      <Row label="自动清理缓存" hint="缓存文件超过上限时，自动删除最久没用到的缓存">
        <select value={CACHE_LIMITS.includes(limit) ? limit : 0} onChange={(e) => {
            useSettings.getState().set({ cacheLimitMB: Number(e.target.value) });
            void C.trimCache().then(() => api.cacheSize().then(setBytes, () => {}));
          }}
        >
          {CACHE_LIMITS.map((mb) => (
            <option key={mb} value={mb}>
              {mb ? `超过 ${formatBytes(mb * 1024 * 1024)} 时` : "不自动清理"}
            </option>
          ))}
        </select>
      </Row>
      <Row label="后台自动优化" hint="每隔 30 分钟在后台静默整理一次动画和渲染缓存，长时间播放也保持流畅">
        <Switch on={autoOptimize} onChange={(v) => useSettings.getState().set({ autoOptimize: v })} />
      </Row>
    </>
  );
}

function About() {
  const reset = () => {
    const keep = useSettings.getState();
    useSettings.setState({ ...defaultSettings, recent: keep.recent, positions: keep.positions, lyricOffsets: keep.lyricOffsets });
  };
  return (
    <>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <div className="empty" style={{ height: "auto", padding: 0 }}>
          <div className="logo" style={{ width: 56, height: 56, borderRadius: 16 }}>
            <Icon name="play" size={26} />
          </div>
        </div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>LightPlayer</div>
          <div className="muted">版本 {__APP_VERSION__}</div>
        </div>
      </div>
      <p className="note" style={{ marginTop: 16 }}>
        一款轻量的桌面多媒体播放器：几乎支持所有音视频格式（由 FFmpeg 提供解码 / 转码），支持同名歌词自动加载、手动打标制作歌词，
        并内置基于 Whisper（whisper.cpp）的本地离线歌词识别。
      </p>
      <p className="note">
        第三方组件：Tauri、React、FFmpeg（LGPL/GPL）、whisper.cpp（MIT）、OpenAI Whisper 模型权重（MIT）、Silero VAD（MIT）、hls.js（Apache-2.0）。
      </p>
      <UpdateSettings />
      <CacheRow />
      <h3>重置</h3>
      <Row label="恢复默认设置" hint="不会删除歌词、模型和播放记录">
        <button className="btn danger" onClick={reset}>
          恢复默认
        </button>
      </Row>
      <EggRow />
    </>
  );
}

/** Tucked away at the very bottom of 关于. */
function EggRow() {
  const eggs = useSettings((st) => st.eggs);
  return (
    <Row label="是否激活彩蛋">
      <Switch on={eggs} onChange={(on) => useSettings.getState().set({ eggs: on })} />
    </Row>
  );
}

/** Settings > 外观: which player page layout, and a way into the editor. */
function LayoutRow() {
  const active = useLayouts((st) => activeLayout(st).id);
  const custom = useLayouts((st) => st.custom);
  const plugin = useLayouts((st) => st.plugin);
  const list = [...BUILTIN_LAYOUTS, ...custom, ...plugin];
  return (
    <Row label="播放页布局" hint="唱片形封面、元素位置与样式等；在播放页的“布局”菜单中编辑">
      <div className="layout-row">
        <select value={active} onChange={(e) => setActiveLayout(e.target.value)}>
          {list.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
              {l.plugin ? "（插件）" : ""}
            </option>
          ))}
        </select>
        <button
          className="btn small"
          onClick={() => {
            useUI.setState({ overlay: null, page: "player" });
            requestAnimationFrame(() => requestAnimationFrame(editActiveLayout));
          }}
          {...tip("没有播放歌曲时，用示例歌曲编辑")}
        >
          编辑…
        </button>
      </div>
    </Row>
  );
}

export function SettingsDialog() {
  const tab = useUI((s) => s.settingsTab);
  const close = () => useUI.setState({ overlay: null });
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog wide" data-lp="settings" style={{ height: "min(680px, calc(100vh - 48px))" }}>
        <header>
          <h2>设置</h2>
          <button className="icon-btn" onClick={close}>
            <Icon name="close" />
          </button>
        </header>
        <div className="settings">
          <nav>
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => useUI.setState({ settingsTab: t.id })}>
                <Icon name={t.icon} size={17} /> {t.label}
              </button>
            ))}
          </nav>
          <div className="pane">
            {tab === "appearance" && <Appearance />}
            {tab === "playback" && <Playback />}
            {tab === "lyrics" && <LyricsSettings />}
            {tab === "asr" && (
              <>
                <div className="row-actions">
                  <span className="muted">识别歌词和字幕的任务会排队依次进行。</span>
                  <button className="btn small" onClick={() => useUI.setState({ overlay: "asrTasks" })}>
                    <Icon name="list" size={14} /> 查看识别任务
                  </button>
                </div>
                <h3>识别模型</h3>
                <ModelManager />
                <h3>识别选项</h3>
                <AsrOptions />
              </>
            )}
            {tab === "netease" && <NeteaseSettings />}
            {tab === "lan" && <LanSettings />}
            {tab === "plugins" && <PluginSettings />}
            {tab === "shortcuts" && <Shortcuts />}
            {tab === "about" && <About />}
          </div>
        </div>
      </div>
    </div>
  );
}
