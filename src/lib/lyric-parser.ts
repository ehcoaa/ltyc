import type { LyricLine as CoreLyricLine } from "@applemusic-like-lyrics/core";
import {
  decryptQrcHex,
  parseEslrc,
  parseLqe,
  parseLrc,
  parseLrcA2,
  parseLyl,
  parseLys,
  parseQrc,
  parseTTML,
  parseYrc,
  type LyricLine as ParsedLyricLine,
} from "@applemusic-like-lyrics/lyric";

type ParserOutput = {
  artist?: string;
  lines: ParsedLyricLine[];
  title?: string;
};

const INLINE_TIMESTAMP_PATTERN = /\[(\d{1,2}:\d{2}(?:\.\d{1,3})?)\]/g;

type ParserDefinition = {
  extensions: string[];
  format: string;
  parse: (text: string) => ParserOutput;
};

const PARSERS: ParserDefinition[] = [
  {
    extensions: ["ttml", "xml"],
    format: "TTML",
    parse: (text) => {
      const parsed = parseTTML(text);
      const metadata = new Map(parsed.metadata);
      return {
        lines: parsed.lines,
        title: metadata.get("musicName")?.[0] ?? metadata.get("title")?.[0],
        artist: metadata.get("artists")?.join(" / ") ?? metadata.get("artist")?.join(" / "),
      };
    },
  },
  {
    extensions: ["lrca2"],
    format: "LRCA2",
    parse: (text) => ({ lines: parseLrcA2(text) }),
  },
  {
    extensions: ["lrc"],
    format: "LRC",
    parse: (text) => ({ lines: parseLrc(text) }),
  },
  {
    extensions: ["yrc"],
    format: "YRC",
    parse: (text) => ({ lines: parseYrc(text) }),
  },
  {
    extensions: ["qrc"],
    format: "QRC",
    parse: (text) => ({ lines: parseQrc(text) }),
  },
  {
    extensions: ["eqrc"],
    format: "EQRC",
    parse: (text) => ({ lines: parseQrc(decryptQrcHex(text.trim())) }),
  },
  {
    extensions: ["eslrc"],
    format: "ESLRC",
    parse: (text) => ({ lines: parseEslrc(text) }),
  },
  {
    extensions: ["lys"],
    format: "LYS",
    parse: (text) => ({ lines: parseLys(text) }),
  },
  {
    extensions: ["lyl"],
    format: "LYL",
    parse: (text) => ({ lines: parseLyl(text) }),
  },
  {
    extensions: ["lqe"],
    format: "LQE",
    parse: (text) => ({ lines: parseLqe(text) }),
  },
];

const supportedExtensions = Array.from(
  new Set(PARSERS.flatMap((parser) => parser.extensions)),
);

export const LYRIC_FILE_ACCEPT = supportedExtensions
  .map((extension) => `.${extension}`)
  .join(",");

export const SUPPORTED_FORMAT_LABELS = supportedExtensions
  .map((extension) => extension.toUpperCase())
  .join(" / ");

export const DEMO_LYRIC_FILE = "starlight-demo.lrc";

export const DEMO_LYRIC_TEXT = `[ti:旅途未晚]
[ar:AMLL Demo]
[00:00.00]把歌词文件导入进来
[00:05.60]这里就会立刻开始滚动预览
[00:11.50]你也可以再导入一段音频
[00:17.40]让歌词跟着真实的时间轴同步
[00:23.80]如果暂时没有音频也没关系
[00:29.80]页面会自动推进时间轴演示效果
[00:36.40]背景和字体颜色都能在设置里调整
[00:43.10]现在试试看导入你自己的歌词吧`;

function normalizeLines(lines: ParsedLyricLine[]): CoreLyricLine[] {
  return lines.map((line) => ({
    ...line,
    words: line.words.map((word) => ({
      ...word,
      obscene: false,
    })),
  }));
}

function parseTimestampToMs(timestamp: string) {
  const [minutePart, secondPart = "0"] = timestamp.split(":");
  const [secondValue, decimalValue = "0"] = secondPart.split(".");
  const minutes = Number.parseInt(minutePart, 10);
  const seconds = Number.parseInt(secondValue, 10);
  const milliseconds = Number.parseInt(decimalValue.padEnd(3, "0").slice(0, 3), 10);
  return minutes * 60_000 + seconds * 1000 + milliseconds;
}

function convertInlineTimestampWord(line: CoreLyricLine): CoreLyricLine {
  if (line.words.length !== 1) {
    return line;
  }

  const [onlyWord] = line.words;
  const rawText = onlyWord.word;

  if (!INLINE_TIMESTAMP_PATTERN.test(rawText)) {
    INLINE_TIMESTAMP_PATTERN.lastIndex = 0;
    return line;
  }

  INLINE_TIMESTAMP_PATTERN.lastIndex = 0;

  const words: CoreLyricLine["words"] = [];
  let previousTime = onlyWord.startTime;
  let cursor = 0;
  let match = INLINE_TIMESTAMP_PATTERN.exec(rawText);

  while (match) {
    const nextTime = parseTimestampToMs(match[1]);
    const segment = rawText.slice(cursor, match.index);

    if (segment.length > 0) {
      words.push({
        startTime: previousTime,
        endTime: nextTime,
        word: segment,
        obscene: false,
      });
    }

    previousTime = nextTime;
    cursor = match.index + match[0].length;
    match = INLINE_TIMESTAMP_PATTERN.exec(rawText);
  }

  const tail = rawText.slice(cursor);
  if (tail.length > 0) {
    words.push({
      startTime: previousTime,
      endTime: Math.max(previousTime, onlyWord.endTime),
      word: tail,
      obscene: false,
    });
  }

  INLINE_TIMESTAMP_PATTERN.lastIndex = 0;

  if (words.length === 0) {
    return line;
  }

  const startTime = words[0]?.startTime ?? line.startTime;
  const endTime = words.at(-1)?.endTime ?? line.endTime;

  return {
    ...line,
    startTime,
    endTime: Math.max(line.endTime, endTime),
    words,
  };
}

function normalizeLrcCompatibleLines(lines: CoreLyricLine[]) {
  const normalizedLines = lines.map(convertInlineTimestampWord);

  return normalizedLines.map((line, index) => {
    const nextLineStart = normalizedLines[index + 1]?.startTime;
    const lastWordEnd = line.words.reduce(
      (max, word) => Math.max(max, word.endTime, word.startTime),
      line.startTime,
    );

    let endTime = Math.max(lastWordEnd, line.startTime);

    if (typeof nextLineStart === "number" && nextLineStart > line.startTime) {
      endTime = Math.min(
        Math.max(line.endTime, lastWordEnd),
        nextLineStart,
      );
      endTime = Math.max(endTime, lastWordEnd);
    }

    return {
      ...line,
      endTime,
    };
  });
}

function getFileExtension(fileName: string) {
  const extension = fileName.split(".").pop()?.trim().toLowerCase();
  return extension ?? "";
}

function getFileBaseName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "");
}

function getParserCandidates(fileName: string) {
  const extension = getFileExtension(fileName);
  const prioritizedParsers = PARSERS.filter((parser) =>
    parser.extensions.includes(extension),
  );
  const fallbackParsers = PARSERS.filter(
    (parser) => !parser.extensions.includes(extension),
  );
  return [...prioritizedParsers, ...fallbackParsers];
}

function extractBracketMeta(text: string, key: string) {
  const match = text.match(new RegExp(`^\\[${key}:([^\\]]+)\\]$`, "im"));
  return match?.[1]?.trim() ?? "";
}

export function isSupportedLyricFile(fileName: string) {
  const extension = getFileExtension(fileName);
  return supportedExtensions.includes(extension);
}

export function parseLyricFile(fileName: string, text: string) {
  const sanitizedText = text.replace(/^\uFEFF/, "");
  const candidates = getParserCandidates(fileName);
  const fallbackTitle = getFileBaseName(fileName);
  const taggedTitle = extractBracketMeta(sanitizedText, "ti");
  const taggedArtist = extractBracketMeta(sanitizedText, "ar");

  for (const parser of candidates) {
    try {
      const parsed = parser.parse(sanitizedText);
      const lines = normalizeLrcCompatibleLines(normalizeLines(parsed.lines));
      if (lines.length > 0) {
        return {
          format: parser.format,
          lines,
          meta: {
            title: parsed.title?.trim() || taggedTitle || fallbackTitle,
            artist: parsed.artist?.trim() || taggedArtist,
          },
        };
      }
    } catch {
      continue;
    }
  }

  throw new Error(`未能识别歌词文件格式，请尝试导入 ${SUPPORTED_FORMAT_LABELS}。`);
}
