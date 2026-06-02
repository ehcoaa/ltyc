import type { LyricLine } from "@applemusic-like-lyrics/core";

export const EXPORT_VIDEO_WIDTH = 430;
export const EXPORT_VIDEO_HEIGHT = 932;
export const EXPORT_VIDEO_FPS = 30;

type ExportProgressHandler = (progress: number) => void;

export type RecordLyricsVideoOptions = {
  artist: string;
  backgroundColor: string;
  durationMs: number;
  fontColor: string;
  lyricFontSize: number;
  lyricLines: LyricLine[];
  onProgress?: ExportProgressHandler;
  themeMode?: "dark" | "light";
  transparentBackground?: boolean;
  title: string;
};

type LyricBlockLayout = {
  gapAfter: number;
  height: number;
  lines: string[];
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function easeInOutCubic(value: number) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - ((-2 * value + 2) ** 3) / 2;
}

function hexToRgb(hex: string) {
  const normalized = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return { r: 0, g: 0, b: 0 };
  }

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function withAlpha(hex: string, alpha: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixColors(colorA: string, colorB: string, weightA: number) {
  const rgbA = hexToRgb(colorA);
  const rgbB = hexToRgb(colorB);
  const weightB = 1 - weightA;
  const r = Math.round(rgbA.r * weightA + rgbB.r * weightB);
  const g = Math.round(rgbA.g * weightA + rgbB.g * weightB);
  const b = Math.round(rgbA.b * weightA + rgbB.b * weightB);
  return `rgb(${r}, ${g}, ${b})`;
}

function formatClock(ms: number) {
  const totalMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(totalMs / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(1, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function getLineText(line: LyricLine) {
  return line.words.map((word) => word.word).join("");
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  const result: string[] = [];
  let current = "";

  for (const char of Array.from(text)) {
    const candidate = current + char;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      result.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }

  if (current.trim().length > 0 || current.length > 0) {
    result.push(current);
  }

  return result.length > 0 ? result : [text];
}

function getActiveLineIndex(lines: LyricLine[], currentTimeMs: number) {
  if (lines.length === 0) {
    return -1;
  }

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (currentTimeMs >= lines[index].startTime) {
      return index;
    }
  }

  return 0;
}

function getLineLayout(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  fontSize: number,
  maxWidth: number,
) {
  ctx.font = `900 ${fontSize}px "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif`;
  const lines = wrapText(ctx, getLineText(line), maxWidth);
  const lineHeight = fontSize * 1.06;
  const height = lines.length * lineHeight;
  return {
    gapAfter: fontSize * 0.56,
    height,
    lines,
  } satisfies LyricBlockLayout;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawControlButton(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  fillColor: string,
  iconColor: string,
  shadowColor: string,
  type: "pause" | "play" | "previous" | "next",
) {
  const radius = size / 2;
  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.shadowBlur = 24;
  ctx.shadowColor = shadowColor;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = iconColor;
  ctx.strokeStyle = iconColor;
  ctx.lineWidth = 3.2;

  if (type === "play") {
    ctx.beginPath();
    ctx.moveTo(centerX - 10, centerY - 15);
    ctx.lineTo(centerX + 16, centerY);
    ctx.lineTo(centerX - 10, centerY + 15);
    ctx.closePath();
    ctx.fill();
  } else if (type === "pause") {
    ctx.fillRect(centerX - 11, centerY - 16, 8, 32);
    ctx.fillRect(centerX + 3, centerY - 16, 8, 32);
  } else if (type === "previous") {
    ctx.beginPath();
    ctx.moveTo(centerX + 6, centerY - 12);
    ctx.lineTo(centerX - 10, centerY);
    ctx.lineTo(centerX + 6, centerY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(centerX - 16, centerY - 12, 4, 24);
  } else if (type === "next") {
    ctx.beginPath();
    ctx.moveTo(centerX - 6, centerY - 12);
    ctx.lineTo(centerX + 10, centerY);
    ctx.lineTo(centerX - 6, centerY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(centerX + 12, centerY - 12, 4, 24);
  }

  ctx.restore();
}

function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  options: RecordLyricsVideoOptions,
  currentTimeMs: number,
) {
  const {
    artist,
    backgroundColor,
    durationMs,
    fontColor,
    lyricFontSize,
    lyricLines,
    transparentBackground,
    themeMode = "light",
    title,
  } = options;

  const width = EXPORT_VIDEO_WIDTH;
  const height = EXPORT_VIDEO_HEIGHT;
  const safeX = 56;
  const contentWidth = width - safeX * 2;
  const lyricTop = 240;
  const lyricHeight = 420;
  const centerY = lyricTop + lyricHeight * 0.5;
  const titleColor = fontColor;
  const subtitleColor =
    themeMode === "dark"
      ? withAlpha(fontColor, 0.7)
      : mixColors(fontColor, backgroundColor, 0.42);
  const idleColor =
    themeMode === "dark"
      ? fontColor
      : mixColors(fontColor, backgroundColor, 0.2);
  const farColor =
    themeMode === "dark"
      ? fontColor
      : mixColors(fontColor, backgroundColor, 0.08);
  const controlFill = themeMode === "dark" ? "rgba(255, 255, 255, 0.12)" : "rgba(255, 255, 255, 0.76)";
  const controlIcon = themeMode === "dark" ? "rgba(255, 255, 255, 0.94)" : "rgba(0, 0, 0, 0.92)";
  const controlShadow = themeMode === "dark" ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.06)";
  const progressRest = themeMode === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(17, 24, 39, 0.08)";
  const progressActive = themeMode === "dark" ? "rgba(255, 255, 255, 0.34)" : "rgba(17, 24, 39, 0.18)";
  const activeIndex = getActiveLineIndex(lyricLines, currentTimeMs);
  const nextLine = activeIndex >= 0 ? lyricLines[activeIndex + 1] : undefined;
  let transitionOffset = 0;

  ctx.clearRect(0, 0, width, height);
  if (!transparentBackground) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);

    if (themeMode !== "dark") {
      const glow = ctx.createRadialGradient(
        width / 2,
        0,
        0,
        width / 2,
        height * 0.4,
        height * 0.9,
      );
      glow.addColorStop(0, withAlpha("#ffffff", 0.78));
      glow.addColorStop(1, withAlpha(backgroundColor, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = titleColor;
  ctx.font = `900 42px "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif`;
  ctx.fillText(title, width / 2, 150);

  ctx.fillStyle = subtitleColor;
  ctx.font = `400 20px "Avenir Next", "PingFang SC", sans-serif`;
  ctx.fillText(artist || "未填写歌手", width / 2, 194);

  ctx.save();
  ctx.beginPath();
  ctx.rect(safeX - 8, lyricTop, contentWidth + 16, lyricHeight);
  ctx.clip();

  const activeLayout =
    activeIndex >= 0
      ? getLineLayout(ctx, lyricLines[activeIndex], lyricFontSize, contentWidth)
      : undefined;
  const nextLayout =
    nextLine
      ? getLineLayout(ctx, nextLine, lyricFontSize, contentWidth)
      : undefined;

  if (activeLayout && nextLine) {
    const preScrollMs = 750;
    const transitionStart = nextLine.startTime - preScrollMs;
    const transitionProgress = clamp(
      (currentTimeMs - transitionStart) / preScrollMs,
      0,
      1,
    );
    const shiftDistance =
      (activeLayout.height + (nextLayout?.height ?? activeLayout.height)) / 2 +
      activeLayout.gapAfter;
    transitionOffset = -shiftDistance * easeInOutCubic(transitionProgress);
  }

  if (activeIndex >= 0 && activeLayout) {
    let activeTop = centerY - activeLayout.height / 2 + transitionOffset;

    for (let index = activeIndex - 1; index >= Math.max(0, activeIndex - 4); index -= 1) {
      const layout = getLineLayout(ctx, lyricLines[index], lyricFontSize * 0.94, contentWidth);
      activeTop -= layout.gapAfter + layout.height;
      const distance = activeIndex - index;
      const color = distance === 1 ? idleColor : farColor;
      const alpha =
        themeMode === "dark"
          ? distance === 1
            ? 0.34
            : 0.14
          : distance === 1
            ? 0.55
            : 0.18;

      ctx.fillStyle = withAlpha(color, alpha);
      ctx.font = `500 ${lyricFontSize * 0.94}px "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif`;
      ctx.textAlign = "left";

      layout.lines.forEach((lineText, lineIndex) => {
        ctx.fillText(
          lineText,
          safeX,
          activeTop + (lineIndex + 1) * lyricFontSize * 1.02,
        );
      });
    }

    ctx.fillStyle = titleColor;
    ctx.font = `900 ${lyricFontSize}px "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif`;
    ctx.textAlign = "left";
    activeLayout.lines.forEach((lineText, lineIndex) => {
      ctx.fillText(
        lineText,
        safeX,
        centerY - activeLayout.height / 2 + transitionOffset + (lineIndex + 1) * lyricFontSize * 1.02,
      );
    });

    let nextTop =
      centerY +
      activeLayout.height / 2 +
      activeLayout.gapAfter +
      transitionOffset;
    for (
      let index = activeIndex + 1;
      index <= Math.min(lyricLines.length - 1, activeIndex + 4);
      index += 1
    ) {
      const layout = getLineLayout(ctx, lyricLines[index], lyricFontSize * 0.94, contentWidth);
      const distance = index - activeIndex;
      const color = distance === 1 ? idleColor : farColor;
      const alpha =
        themeMode === "dark"
          ? distance === 1
            ? 0.34
            : 0.14
          : distance === 1
            ? 0.55
            : 0.18;

      ctx.fillStyle = withAlpha(color, alpha);
      ctx.font = `500 ${lyricFontSize * 0.94}px "Avenir Next Condensed", "DIN Alternate", "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      layout.lines.forEach((lineText, lineIndex) => {
        ctx.fillText(
          lineText,
          safeX,
          nextTop + (lineIndex + 1) * lyricFontSize * 1.02,
        );
      });

      nextTop += layout.height + layout.gapAfter;
    }
  }

  ctx.restore();

  const progress = durationMs > 0 ? clamp(currentTimeMs / durationMs, 0, 1) : 0;
  const trackX = safeX;
  const trackY = 746;
  const trackWidth = contentWidth;
  const trackHeight = 3;
  const thumbRadius = 10;

  ctx.fillStyle = progressRest;
  drawRoundedRect(ctx, trackX, trackY, trackWidth, trackHeight, trackHeight / 2);
  ctx.fill();

  ctx.fillStyle = progressActive;
  drawRoundedRect(
    ctx,
    trackX,
    trackY,
    trackWidth * progress,
    trackHeight,
    trackHeight / 2,
  );
  ctx.fill();

  const thumbX = trackX + trackWidth * progress;
  const thumbY = trackY + trackHeight / 2;
  ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
  ctx.shadowBlur = 16;
  ctx.shadowColor = themeMode === "dark" ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.08)";
  ctx.beginPath();
  ctx.arc(thumbX, thumbY, thumbRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = subtitleColor;
  ctx.font = `400 14px "Avenir Next", "PingFang SC", sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(formatClock(currentTimeMs), trackX, trackY + 46);
  ctx.textAlign = "right";
  ctx.fillText(formatClock(durationMs), trackX + trackWidth, trackY + 46);

  drawControlButton(ctx, width / 2 - 136, 858, 84, controlFill, controlIcon, controlShadow, "previous");
  drawControlButton(ctx, width / 2, 852, 108, controlFill, controlIcon, controlShadow, "pause");
  drawControlButton(ctx, width / 2 + 136, 858, 84, controlFill, controlIcon, controlShadow, "next");
}

function pickRecorderMimeType() {
  const mimeTypes = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];

  for (const mimeType of mimeTypes) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return "";
}

export async function recordLyricsVideo(
  options: RecordLyricsVideoOptions,
) {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    throw new Error("当前环境不支持视频录制。");
  }

  if (options.lyricLines.length === 0 || options.durationMs <= 0) {
    throw new Error("请先导入歌词，再开始录制。");
  }

  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_VIDEO_WIDTH;
  canvas.height = EXPORT_VIDEO_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("初始化导出画布失败。");
  }

  renderVideoFrame(ctx, options, 0);

  const stream = canvas.captureStream(EXPORT_VIDEO_FPS);
  const mimeType = pickRecorderMimeType();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
  });
  const chunks: Blob[] = [];

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  const result = new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => {
      reject(new Error("录制过程中发生错误。"));
    };
    recorder.onstop = () => {
      resolve(
        new Blob(chunks, {
          type: recorder.mimeType || "video/webm",
        }),
      );
    };
  });

  recorder.start(1000);

  const startAt = performance.now();
  let rafId = 0;
  let lastProgress = -1;

  await new Promise<void>((resolve) => {
    const render = (now: number) => {
      const elapsed = Math.min(options.durationMs, now - startAt);
      renderVideoFrame(ctx, options, elapsed);

      const progress = elapsed / options.durationMs;
      if (progress - lastProgress >= 0.01) {
        lastProgress = progress;
        options.onProgress?.(progress);
      }

      if (elapsed >= options.durationMs) {
        options.onProgress?.(1);
        window.setTimeout(() => {
          recorder.stop();
          resolve();
        }, 250);
        return;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
  });

  cancelAnimationFrame(rafId);

  return result;
}
