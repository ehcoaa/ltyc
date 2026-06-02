import type { LyricLine } from "@applemusic-like-lyrics/core";
import { LyricPlayer } from "@applemusic-like-lyrics/react";
import {
  startTransition,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent,
} from "react";
import "./App.css";
import {
  DEMO_LYRIC_FILE,
  DEMO_LYRIC_TEXT,
  LYRIC_FILE_ACCEPT,
  SUPPORTED_FORMAT_LABELS,
  isSupportedLyricFile,
  parseLyricFile,
} from "./lib/lyric-parser";
import {
  EXPORT_VIDEO_HEIGHT,
  EXPORT_VIDEO_WIDTH,
  recordLyricsVideo,
} from "./lib/export-video";

const THEME_PRESETS = {
  dark: {
    background: "#000000",
    font: "#ffffff",
  },
  light: {
    background: "#ffffff",
    font: "#000000",
  },
} as const;
const DEFAULT_BACKGROUND = THEME_PRESETS.light.background;
const DEFAULT_FONT = THEME_PRESETS.light.font;
const DEFAULT_LYRIC_FONT_SIZE = 30;
const VIRTUAL_END_PADDING_MS = 2400;
const SEEK_STEP_MS = 5000;
const INITIAL_DEMO = parseLyricFile(DEMO_LYRIC_FILE, DEMO_LYRIC_TEXT);

type ThemeMode = keyof typeof THEME_PRESETS;
type ThemeStyle = CSSProperties & Record<`--${string}`, string>;
function formatClock(ms: number) {
  const totalMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(totalMs / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(1, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function getLyricDuration(lines: LyricLine[]) {
  return lines.reduce((max, line) => Math.max(max, line.endTime), 0);
}

function getBaseName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "");
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function hexToRgb(hex: string) {
  const normalized = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return null;
  }

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function withAlpha(hex: string, alpha: number) {
  const rgb = hexToRgb(hex);
  if (!rgb) {
    return `rgba(0, 0, 0, ${alpha})`;
  }

  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function mixColors(colorA: string, colorB: string, weightA: number) {
  const rgbA = hexToRgb(colorA);
  const rgbB = hexToRgb(colorB);

  if (!rgbA || !rgbB) {
    return colorA;
  }

  const weightB = 1 - weightA;
  const r = Math.round(rgbA.r * weightA + rgbB.r * weightB);
  const g = Math.round(rgbA.g * weightA + rgbB.g * weightB);
  const b = Math.round(rgbA.b * weightA + rgbB.b * weightB);

  return `rgb(${r}, ${g}, ${b})`;
}

function IconSettings() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6 7h8M17 7h1M14 12h4M6 12h5M6 17h12M10 7a1.5 1.5 0 1 1 0 0M13 12a1.5 1.5 0 1 1 0 0M16 17a1.5 1.5 0 1 1 0 0"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function IconPrevious() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 6v12" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
      <path d="M18 7 10 12l8 5V7Z" fill="currentColor" />
    </svg>
  );
}

function IconNext() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17 6v12" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
      <path d="m6 7 8 5-8 5V7Z" fill="currentColor" />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m8 6 10 6-10 6V6Z" fill="currentColor" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6h3v12H8zm5 0h3v12h-3z" fill="currentColor" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M7 7l10 10M17 7 7 17"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function App() {
  const audioRef = useRef<HTMLAudioElement>(null);

  const [playerInstanceKey, setPlayerInstanceKey] = useState(0);
  const [lyricLines, setLyricLines] = useState<LyricLine[]>(INITIAL_DEMO.lines);
  const [lyricName, setLyricName] = useState(DEMO_LYRIC_FILE);
  const [lyricFormat, setLyricFormat] = useState(INITIAL_DEMO.format);
  const [songTitle, setSongTitle] = useState(INITIAL_DEMO.meta.title);
  const [artistName, setArtistName] = useState(INITIAL_DEMO.meta.artist);
  const [audioName, setAudioName] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioDurationMs, setAudioDurationMs] = useState(0);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [virtualPlaying, setVirtualPlaying] = useState(true);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isDraggingLyric, setIsDraggingLyric] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [backgroundColor, setBackgroundColor] = useState<string>(DEFAULT_BACKGROUND);
  const [fontColor, setFontColor] = useState<string>(DEFAULT_FONT);
  const [lyricFontSize, setLyricFontSize] = useState(DEFAULT_LYRIC_FONT_SIZE);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportUrl, setExportUrl] = useState("");
  const [transparentExport, setTransparentExport] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [message, setMessage] = useState(
    `已加载示例歌词：${INITIAL_DEMO.meta.title} · ${INITIAL_DEMO.lines.length} 行`,
  );
  const [error, setError] = useState("");

  const lyricDurationMs = getLyricDuration(lyricLines);
  const usingAudio = audioUrl.length > 0;
  const isPlaying = usingAudio ? isAudioPlaying : virtualPlaying;
  const isDarkTheme = themeMode === "dark";
  const effectiveDurationMs = usingAudio
    ? Math.max(audioDurationMs, lyricDurationMs, 1000)
    : Math.max(lyricDurationMs + VIRTUAL_END_PADDING_MS, 1000);
  const displayDurationMs = usingAudio
    ? Math.max(audioDurationMs, lyricDurationMs, 0)
    : lyricDurationMs;
  const progressPercent =
    effectiveDurationMs > 0 ? (Math.min(currentTimeMs, effectiveDurationMs) / effectiveDurationMs) * 100 : 0;
  const themeStyle: ThemeStyle = {
    "--page-bg": backgroundColor,
    "--page-bg-soft": isDarkTheme ? backgroundColor : mixColors(backgroundColor, "#ffffff", 0.82),
    "--page-glow-top": isDarkTheme ? "rgba(0, 0, 0, 0)" : "rgba(255, 255, 255, 0.7)",
    "--page-glow-center": isDarkTheme ? "rgba(0, 0, 0, 0)" : "rgba(255, 255, 255, 0.34)",
    "--page-glow-bottom": isDarkTheme ? "rgba(0, 0, 0, 0)" : "rgba(255, 255, 255, 0.4)",
    "--font-color": fontColor,
    "--lyric-font-size": `${lyricFontSize}px`,
    "--font-soft": mixColors(fontColor, backgroundColor, 0.42),
    "--font-faint": mixColors(fontColor, backgroundColor, 0.2),
    "--lyric-active": fontColor,
    "--lyric-idle": mixColors(fontColor, backgroundColor, 0.2),
    "--lyric-far": mixColors(fontColor, backgroundColor, 0.08),
    "--surface": isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.34)",
    "--surface-strong": isDarkTheme ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.58)",
    "--surface-border": isDarkTheme ? "rgba(255, 255, 255, 0.12)" : "rgba(255, 255, 255, 0.66)",
    "--surface-shadow": isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.26)",
    "--overlay": withAlpha(fontColor, 0.06),
    "--drawer-bg": isDarkTheme ? "rgba(10, 10, 10, 0.88)" : withAlpha("#ffffff", 0.78),
    "--drawer-border": isDarkTheme ? "rgba(255, 255, 255, 0.08)" : withAlpha(fontColor, 0.08),
    "--card-bg": isDarkTheme ? "rgba(255, 255, 255, 0.06)" : "rgba(255, 255, 255, 0.58)",
    "--pill-bg": isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.74)",
    "--pill-bg-strong": isDarkTheme ? "rgba(255, 255, 255, 0.12)" : "rgba(15, 23, 34, 0.08)",
    "--field-bg": isDarkTheme ? "rgba(255, 255, 255, 0.06)" : "rgba(255, 255, 255, 0.68)",
    "--field-border": isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 34, 0.08)",
    "--track-rest": isDarkTheme ? "rgba(255, 255, 255, 0.14)" : "rgba(17, 24, 39, 0.06)",
    "--track-active": isDarkTheme ? "rgba(255, 255, 255, 0.34)" : "rgba(17, 24, 39, 0.18)",
    "--thumb-bg": "rgba(255, 255, 255, 0.98)",
    "--thumb-shadow": isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.08)",
    "--progress": `${progressPercent}%`,
  };

  function applyThemePreset(nextThemeMode: ThemeMode) {
    const preset = THEME_PRESETS[nextThemeMode];
    setThemeMode(nextThemeMode);
    setBackgroundColor(preset.background);
    setFontColor(preset.font);
  }

  function revokeAudioUrl(url: string) {
    if (url) {
      URL.revokeObjectURL(url);
    }
  }

  function revokeExportUrl(url: string) {
    if (url) {
      URL.revokeObjectURL(url);
    }
  }

  function resetAudioSource(nextUrl = "") {
    setAudioUrl((previousUrl) => {
      if (previousUrl && previousUrl !== nextUrl) {
        revokeAudioUrl(previousUrl);
      }
      return nextUrl;
    });
  }

  function seekTo(nextTimeMs: number) {
    const maxTime = usingAudio && audioDurationMs > 0 ? audioDurationMs : effectiveDurationMs;
    const clampedTime = clamp(nextTimeMs, 0, maxTime);
    setCurrentTimeMs(clampedTime);

    const audio = audioRef.current;
    if (usingAudio && audio) {
      audio.currentTime = clampedTime / 1000;
    }
  }

  function applyLyricText(fileName: string, text: string, sourceLabel: string) {
    const parsed = parseLyricFile(fileName, text);

    setCurrentTimeMs(0);
    setPlayerInstanceKey((value) => value + 1);
    setLyricLines(parsed.lines);
    setLyricName(fileName);
    setLyricFormat(parsed.format);
    setSongTitle(parsed.meta.title);
    setArtistName(parsed.meta.artist);
    setError("");
    setMessage(`${sourceLabel}：${parsed.meta.title} · ${parsed.format}`);
    setSettingsOpen(false);

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }

    setIsAudioPlaying(false);
    if (!usingAudio) {
      setVirtualPlaying(true);
    }
  }

  async function handleLyricFile(file: File) {
    try {
      const text = await file.text();
      applyLyricText(file.name, text, "已导入歌词");
    } catch (caughtError) {
      const nextError =
        caughtError instanceof Error ? caughtError.message : "歌词文件读取失败。";
      setError(nextError);
      setMessage("歌词导入失败");
    }
  }

  function loadDemoLyrics() {
    try {
      applyLyricText(DEMO_LYRIC_FILE, DEMO_LYRIC_TEXT, "已加载示例歌词");
    } catch (caughtError) {
      const nextError =
        caughtError instanceof Error ? caughtError.message : "示例歌词加载失败。";
      setError(nextError);
      setMessage("示例歌词加载失败");
    }
  }

  function togglePlayback() {
    if (usingAudio) {
      const audio = audioRef.current;
      if (!audio) {
        return;
      }

      if (audio.paused) {
        void audio.play().catch(() => {
          setError("浏览器阻止了自动播放，请再点一次播放。");
        });
      } else {
        audio.pause();
      }

      return;
    }

    if (lyricLines.length === 0) {
      return;
    }

    setVirtualPlaying((playing) => !playing);
  }

  function skipBy(deltaMs: number) {
    seekTo(currentTimeMs + deltaMs);
  }

  function clearAudio() {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    setAudioName("");
    setAudioDurationMs(0);
    setIsAudioPlaying(false);
    resetAudioSource("");
    setCurrentTimeMs(0);

    if (lyricLines.length > 0) {
      setVirtualPlaying(true);
      setMessage("已切回自动演示模式");
    }
  }

  function resetTheme() {
    applyThemePreset("light");
    setLyricFontSize(DEFAULT_LYRIC_FONT_SIZE);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const themeParam = params.get("theme");
    const panelParam = params.get("panel");
    const fontSizeParam = params.get("fontSize");

    if (themeParam === "light" || themeParam === "dark") {
      applyThemePreset(themeParam);
    }

    if (panelParam === "settings") {
      setSettingsOpen(true);
    }

    if (fontSizeParam) {
      const nextFontSize = Number(fontSizeParam);
      if (Number.isFinite(nextFontSize)) {
        setLyricFontSize(clamp(nextFontSize, 16, 84));
      }
    }
  }, []);

  async function handleStartRecording() {
    if (lyricLines.length === 0 || lyricDurationMs <= 0) {
      setError("请先导入有效歌词，再开始录制。");
      return;
    }

    setIsRecordingVideo(true);
    setExportProgress(0);
    setError("");
    setMessage("正在录制视频，请保持页面打开直到完成。");
    revokeExportUrl(exportUrl);
    setExportUrl("");

    try {
      const blob = await recordLyricsVideo({
        artist: artistName || "未填写歌手",
        backgroundColor,
        durationMs: displayDurationMs,
        fontColor,
        lyricFontSize,
        lyricLines,
        onProgress: (progress) => setExportProgress(progress),
        themeMode,
        transparentBackground: transparentExport,
        title: songTitle || getBaseName(lyricName),
      });
      const nextUrl = URL.createObjectURL(blob);
      setExportUrl(nextUrl);
      setMessage(`录制完成：${EXPORT_VIDEO_WIDTH}x${EXPORT_VIDEO_HEIGHT} 视频已生成。`);

      const link = document.createElement("a");
      link.href = nextUrl;
      link.download = `${songTitle || getBaseName(lyricName)}-${EXPORT_VIDEO_WIDTH}x${EXPORT_VIDEO_HEIGHT}.webm`;
      link.click();
    } catch (caughtError) {
      const nextError =
        caughtError instanceof Error ? caughtError.message : "录制视频失败。";
      setError(nextError);
      setMessage("录制视频失败");
    } finally {
      setIsRecordingVideo(false);
    }
  }

  function handleLyricInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    void handleLyricFile(file);
  }

  function handleAudioInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    resetAudioSource(nextUrl);
    setAudioName(file.name);
    setAudioDurationMs(0);
    setIsAudioPlaying(false);
    setVirtualPlaying(false);
    setCurrentTimeMs(0);
    setError("");
    setMessage(`已导入音频：${file.name}`);
    setSettingsOpen(false);
  }

  function handleTimelineChange(event: ChangeEvent<HTMLInputElement>) {
    seekTo(Number(event.target.value));
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsDraggingLyric(false);

    const lyricFile = Array.from(event.dataTransfer.files).find((file) =>
      isSupportedLyricFile(file.name),
    );

    if (!lyricFile) {
      setError(`暂不支持这个文件类型，请导入 ${SUPPORTED_FORMAT_LABELS}。`);
      return;
    }

    void handleLyricFile(lyricFile);
  }

  function handleDragEnter(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsDraggingLyric(true);
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const relatedTarget = event.relatedTarget;
    if (relatedTarget instanceof Node && event.currentTarget.contains(relatedTarget)) {
      return;
    }
    setIsDraggingLyric(false);
  }

  useEffect(() => {
    return () => {
      revokeAudioUrl(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      revokeExportUrl(exportUrl);
    };
  }, [exportUrl]);

  useEffect(() => {
    const { body } = document;
    const previousOverflow = body.style.overflow;

    if (settingsOpen) {
      body.style.overflow = "hidden";
    }

    return () => {
      body.style.overflow = previousOverflow;
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!usingAudio) {
      return;
    }

    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    let frameId = 0;

    const syncCurrentTime = () => {
      startTransition(() => {
        setCurrentTimeMs(Math.round(audio.currentTime * 1000));
      });

      if (!audio.paused && !audio.ended) {
        frameId = requestAnimationFrame(syncCurrentTime);
      }
    };

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration)) {
        setAudioDurationMs(Math.round(audio.duration * 1000));
      }
      setCurrentTimeMs(Math.round(audio.currentTime * 1000));
    };

    const onPlay = () => {
      setIsAudioPlaying(true);
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(syncCurrentTime);
    };

    const onPause = () => {
      setIsAudioPlaying(false);
      cancelAnimationFrame(frameId);
      setCurrentTimeMs(Math.round(audio.currentTime * 1000));
    };

    const onEnded = () => {
      setIsAudioPlaying(false);
      cancelAnimationFrame(frameId);
      setCurrentTimeMs(Math.round(audio.duration * 1000));
    };

    const onSeeked = () => {
      setCurrentTimeMs(Math.round(audio.currentTime * 1000));
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("seeked", onSeeked);

    if (audio.readyState >= 1) {
      onLoadedMetadata();
    }

    if (!audio.paused) {
      onPlay();
    }

    return () => {
      cancelAnimationFrame(frameId);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("seeked", onSeeked);
    };
  }, [usingAudio]);

  useEffect(() => {
    if (usingAudio || !virtualPlaying || lyricLines.length === 0) {
      return;
    }

    let frameId = 0;
    let lastFrame = 0;

    const step = (frameTime: number) => {
      if (lastFrame === 0) {
        lastFrame = frameTime;
      }

      const delta = frameTime - lastFrame;
      lastFrame = frameTime;

      startTransition(() => {
        setCurrentTimeMs((previousTime) => {
          const nextTime = previousTime + delta;
          return nextTime >= effectiveDurationMs ? 0 : nextTime;
        });
      });

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [effectiveDurationMs, lyricLines.length, usingAudio, virtualPlaying]);

  return (
    <main
      className={`player-page ${isDraggingLyric ? "dragging" : ""}`}
      style={themeStyle}
      onDrop={handleDrop}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={(event) => event.preventDefault()}
    >
      <div className="player-shell">
        <button
          type="button"
          className="utility-button settings-trigger"
          onClick={() => setSettingsOpen((open) => !open)}
          aria-label="打开设置"
        >
          <IconSettings />
        </button>

        <header className="song-header">
          <h1>{songTitle || getBaseName(lyricName)}</h1>
          <p>{artistName || "未填写歌手"}</p>
        </header>

        <section className="lyrics-stage" aria-label="歌词展示区域">
          <div className="lyrics-mask">
            <LyricPlayer
              key={playerInstanceKey}
              className="lyrics-player"
              alignAnchor="center"
              alignPosition={0.48}
              currentTime={Math.round(currentTimeMs)}
              enableBlur={false}
              enableScale={false}
              enableSpring
              lyricLines={lyricLines}
              playing={isPlaying}
              wordFadeWidth={0.45}
            />
          </div>
        </section>

        <section className="player-controls">
          <div className="timeline-wrap">
            <input
              className="timeline"
              type="range"
              min="0"
              max={effectiveDurationMs}
              value={Math.min(Math.round(currentTimeMs), effectiveDurationMs)}
              onChange={handleTimelineChange}
              aria-label="播放进度"
            />
            <div className="time-row">
              <span>{formatClock(currentTimeMs)}</span>
              <span>{formatClock(displayDurationMs)}</span>
            </div>
          </div>

          <div className="transport-row" aria-label="播放控制">
            <button
              type="button"
              className="transport-button"
              onClick={() => skipBy(-SEEK_STEP_MS)}
              aria-label="后退 5 秒"
            >
              <IconPrevious />
            </button>
            <button
              type="button"
              className="transport-button transport-button-primary"
              onClick={togglePlayback}
              aria-label={isPlaying ? "暂停" : "播放"}
            >
              {isPlaying ? <IconPause /> : <IconPlay />}
            </button>
            <button
              type="button"
              className="transport-button"
              onClick={() => skipBy(SEEK_STEP_MS)}
              aria-label="前进 5 秒"
            >
              <IconNext />
            </button>
          </div>
        </section>

        <audio ref={audioRef} src={audioUrl || undefined} preload="metadata" hidden />

        {settingsOpen ? (
          <>
            <button
              type="button"
              className="drawer-backdrop"
              aria-label="关闭设置"
              onClick={() => setSettingsOpen(false)}
            />
            <aside className="settings-drawer" aria-label="播放器设置">
              <div className="drawer-handle" />
              <div className="drawer-header">
                <div>
                  <strong>设置</strong>
                  <p>主界面保持极简，导入和配色在这里调整。</p>
                </div>
                <button
                  type="button"
                  className="drawer-close"
                  aria-label="关闭设置面板"
                  onClick={() => setSettingsOpen(false)}
                >
                  <IconClose />
                </button>
              </div>

              <div className="drawer-actions">
                <label className="drawer-pill drawer-pill-label file-picker-label">
                  <input
                    className="file-picker-input"
                    type="file"
                    accept={LYRIC_FILE_ACCEPT}
                    onChange={handleLyricInput}
                  />
                  导入歌词
                </label>
                <label className="drawer-pill drawer-pill-label file-picker-label">
                  <input
                    className="file-picker-input"
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioInput}
                  />
                  {usingAudio ? "更换音频" : "导入音频"}
                </label>
                <button type="button" className="drawer-pill" onClick={loadDemoLyrics}>
                  示例歌词
                </button>
                <button type="button" className="drawer-pill" onClick={clearAudio} disabled={!usingAudio}>
                  清空音频
                </button>
                <button
                  type="button"
                  className="drawer-pill drawer-pill-record"
                  onClick={handleStartRecording}
                  disabled={isRecordingVideo || lyricLines.length === 0}
                >
                  {isRecordingVideo ? `录制中 ${Math.round(exportProgress * 100)}%` : "开始录制"}
                </button>
              </div>

              <div className="field-grid">
                <div className="theme-card">
                  <span>主题</span>
                  <div className="theme-options">
                    <button
                      type="button"
                      className={`theme-option ${themeMode === "light" ? "active" : ""}`}
                      onClick={() => applyThemePreset("light")}
                    >
                      浅色模式
                    </button>
                    <button
                      type="button"
                      className={`theme-option ${themeMode === "dark" ? "active" : ""}`}
                      onClick={() => applyThemePreset("dark")}
                    >
                      深色模式
                    </button>
                  </div>
                </div>
                <label className="field">
                  <span>歌曲名</span>
                  <input value={songTitle} onChange={(event) => setSongTitle(event.target.value)} />
                </label>
                <label className="field">
                  <span>歌手</span>
                  <input value={artistName} onChange={(event) => setArtistName(event.target.value)} />
                </label>
              </div>

              <div className="color-grid">
                <label className="color-card">
                  <span>背景颜色</span>
                  <div>
                    <input
                      type="color"
                      value={backgroundColor}
                      onChange={(event) => setBackgroundColor(event.target.value)}
                    />
                    <code>{backgroundColor}</code>
                  </div>
                </label>
                <label className="color-card">
                  <span>字体颜色</span>
                  <div>
                    <input
                      type="color"
                      value={fontColor}
                      onChange={(event) => setFontColor(event.target.value)}
                    />
                    <code>{fontColor}</code>
                  </div>
                </label>
              </div>

              <label className="slider-card">
                <div className="slider-card-head">
                  <span>歌词字号</span>
                  <code>{lyricFontSize}px</code>
                </div>
                <input
                  className="settings-range"
                  type="range"
                  min="16"
                  max="84"
                  step="1"
                  value={lyricFontSize}
                  onChange={(event) => setLyricFontSize(Number(event.target.value))}
                />
              </label>

              <label className="toggle-card">
                <div className="toggle-copy">
                  <span>透明背景导出</span>
                  <small>导出为更适合贴纸剪辑的透明背景 WebM</small>
                </div>
                <input
                  className="toggle-input"
                  type="checkbox"
                  checked={transparentExport}
                  onChange={(event) => setTransparentExport(event.target.checked)}
                />
              </label>

              <div className="drawer-footer">
                <p>
                  当前歌词：{lyricName} · {lyricFormat}
                </p>
                <p>当前主题：{themeMode === "dark" ? "深色模式" : "浅色模式"}</p>
                <p>支持格式：{SUPPORTED_FORMAT_LABELS}</p>
                <p>
                  导出尺寸：{EXPORT_VIDEO_WIDTH} × {EXPORT_VIDEO_HEIGHT}
                </p>
                <p>导出模式：{transparentExport ? "透明背景" : "普通背景"}</p>
                {audioName ? <p>当前音频：{audioName}</p> : null}
                {exportUrl ? (
                  <p>
                    <a
                      className="export-link"
                      href={exportUrl}
                      download={`${songTitle || getBaseName(lyricName)}-${EXPORT_VIDEO_WIDTH}x${EXPORT_VIDEO_HEIGHT}.webm`}
                    >
                      下载刚生成的视频
                    </a>
                  </p>
                ) : null}
                <p>{message}</p>
                {error ? <p className="error-text">{error}</p> : null}
              </div>

              <button type="button" className="reset-theme-button" onClick={resetTheme}>
                重置样式
              </button>
            </aside>
          </>
        ) : null}

        {isDraggingLyric ? (
          <div className="drop-overlay">
            <strong>松手即可导入歌词</strong>
            <span>{SUPPORTED_FORMAT_LABELS}</span>
          </div>
        ) : null}

      </div>
    </main>
  );
}

export default App;
