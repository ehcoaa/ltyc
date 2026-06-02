# AMLL Lyrics Video Demo

一个基于 [amll-dev/applemusic-like-lyrics](https://github.com/amll-dev/applemusic-like-lyrics) 的歌词预览与视频导出 Demo。

这个项目把 AMLL 做成了一个偏移动端播放器风格的单页工具：导入歌词后可以直接预览滚动效果，调整主题、颜色、字号，然后一键导出 `430 × 932` 的完整歌词动画视频，适合继续拿去做剪辑、贴纸或二次包装。

## 功能特性

- 导入歌词文件后立即预览歌词滚动效果
- 支持 `TTML / XML / LRCA2 / LRC / YRC / QRC / EQRC / ESLRC / LYS / LYL / LQE`
- 兼容逐字时间戳 LRC
- 支持浅色 / 深色主题切换
- 支持调整歌曲名、歌手、背景色、字体色、歌词字号
- 支持透明背景导出，更适合贴纸剪辑
- 支持导出固定尺寸歌词动画视频：`430 × 932`
- 可选导入音频，让歌词和音频时间轴同步
- 未导入音频时，内置自动时间轴演示

## 使用截图

### 主播放器

![主播放器](./docs/screenshots/player-light.png)

### 设置抽屉

![设置抽屉](./docs/screenshots/settings-drawer.png)

### 深色主题

![深色主题](./docs/screenshots/player-dark.png)

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动开发环境

```bash
npm run dev
```

默认开发地址：

- [http://localhost:5173](http://localhost:5173)
- [http://127.0.0.1:5173](http://127.0.0.1:5173)

### 生产构建

```bash
npm run build
```

## 使用方式

### 1. 导入歌词

点击右上角设置按钮，打开设置抽屉后：

- 点击 `导入歌词`
- 选择本地歌词文件
- 页面会立刻切换到新的歌词内容

仓库自带了一份示例歌词，可以直接测试：

- [samples/starlight-demo.lrc](/Users/mac/Documents/ltyc/samples/starlight-demo.lrc)

### 2. 调整显示样式

在设置抽屉中可以调整：

- 主题：浅色模式 / 深色模式
- 歌曲名
- 歌手
- 背景颜色
- 字体颜色
- 歌词字号

其中：

- 默认主题是浅色模式
- 默认歌词字号是 `30px`
- 深色模式会同步切换整套 UI，包括抽屉、按钮、进度条和导出画面

### 3. 导出视频

设置完成后点击 `开始录制`：

- 项目会按固定尺寸 `430 × 932` 生成完整歌词动画视频
- 录制完成后会自动下载 `.webm`
- 设置抽屉里也会保留一个下载链接

透明背景导出说明：

- 打开 `透明背景导出` 开关后，会导出更适合做贴纸剪辑的透明背景 WebM
- 是否能直接用于后期，取决于剪辑软件是否支持 `WebM alpha`
- 如果后续你需要更广兼容性的方案，可以继续扩展绿幕导出模式

### 4. 音频同步

如果你还导入了音频文件：

- 歌词会跟着音频时间轴走
- 进度条和当前时间会同步更新

如果没有导入音频：

- 页面会用内置时间轴自动推进歌词动画

## 项目结构

```text
src/
  App.tsx                 主页面与交互逻辑
  App.css                 页面与播放器样式
  index.css               全局样式
  lib/
    lyric-parser.ts       歌词解析与格式兼容
    export-video.ts       视频导出逻辑

samples/
  starlight-demo.lrc      示例歌词

docs/screenshots/
  player-light.png        README 截图：浅色主页面
  settings-drawer.png     README 截图：设置抽屉
  player-dark.png         README 截图：深色主题
```

## 技术说明

- 前端框架：React + Vite + TypeScript
- 歌词渲染：`@applemusic-like-lyrics/react`
- 歌词解析：`@applemusic-like-lyrics/lyric`
- 视频导出：Canvas + `MediaRecorder`

当前导出能力更偏“快速生成可用动画视频”，重点在：

- 固定尺寸输出
- 主题与样式一致性
- 歌词滚动和时间轴控制

## 已验证命令

```bash
npm run build
npm run lint
```

## 备注

- 这是一个 Demo 项目，偏向快速预览和生成素材，不是完整播放器产品
- 导出视频目前默认是 `webm`
- 如果后续要用于更标准的视频生产流程，可以继续扩展：
  - 音频混流导出
  - mp4 转码
  - 绿幕导出
  - 批量歌词渲染
