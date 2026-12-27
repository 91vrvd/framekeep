<div align="center">

# 帧留 Framekeep

浏览器本地 60 帧视频检测与 60fps 恒定帧率导出工作台，原片全程不上传服务器。

**中文** | [English](README_EN.md)

<p><a href="https://91vrvd.github.io/framekeep/"><b>在线体验</b></a></p>

</div>

---

## 功能一览

本工具是纯浏览器本地运行的 60 帧视频检测与导出工作台（原片不上传服务器），聚集了：**防 iOS Safari 自动压帧的原生文件直读与 30fps 降帧预警**、**基于 MediaInfo 的本地帧率/编码参数深度体检**、**基于 ffmpeg.wasm 的抖音 60 帧专用 CFR 恒定帧率锁帧转码（1080P · 60fps CFR · H.264 High · BT.709 SDR，HDR/杜比视界自动映射 SDR）**、**无损 streamcopy 快速转封装**，以及**超 300 MB 大视频的电脑端 FFmpeg 一键命令行生成器**。

## 核心功能

- **防 iOS Safari 自动降帧**：采用无 `accept` 限制的原生文件直读，配合 iPhone「存储到文件 → 选取文件」1:1 透传原片字节，并自动预警疑似被压成 30fps 的素材。
- **抖音 60 帧专用（CFR 锁帧）**：将 iPhone 59.94/59.96 VFR 视频转换为 `1080P · 恒定 60fps (CFR) · H.264 High · BT.709 SDR · GOP 60 · AAC 48kHz 192k · +faststart`，HDR / 杜比视界自动映射为 SDR。
- **无损转封装与大文件指引**：支持 streamcopy 快速换壳；超过 300 MB 的大视频提供电脑端 FFmpeg 一键命令。

## 隐私与技术

所有检测与转码均在当前设备浏览器内通过 **MediaInfo** 与 **ffmpeg.wasm** 本地完成，不会上传任何视频原片。

---

<p align="center">
  <a href="https://github.com/91vrvd/framekeep/issues">问题反馈</a> ·
  <a href="https://github.com/91vrvd">91vrvd</a>
</p>
