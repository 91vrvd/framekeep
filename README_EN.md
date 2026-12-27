<div align="center">

# Framekeep

Browser-local 60fps video inspector and constant frame rate (CFR) export workbench. Your videos never leave your device.

[中文](README.md) | **English**

<p><a href="https://91vrvd.github.io/framekeep/"><b>Open Web App</b></a></p>

</div>

---

## Features at a Glance

A 100% browser-local 60fps video inspection and export workbench (zero uploads) bringing together: **native raw file reads that avoid iOS Safari 30fps downsampling** with automatic low-fps alerts, **local MediaInfo stream/frame-rate analysis**, **ffmpeg.wasm 60fps Constant Frame Rate (CFR) export** (`1080p · H.264 High · BT.709 SDR` with automatic HDR/Dolby Vision tone mapping), **lossless streamcopy remuxing**, and **one-click desktop FFmpeg command generation for files over 300 MB**.

## Highlights

- **Prevent iOS Safari 30fps downsampling**: Reads raw files without `accept` filtering so videos saved via Files keep original bytes, with alerts when input appears transcoded to 30fps.
- **60fps CFR Export**: Converts iPhone 59.94/59.96 VFR clips to `1080p · 60fps CFR · H.264 High · BT.709 SDR · GOP 60 · AAC 48kHz 192k · +faststart` with HDR/Dolby Vision tone mapping.
- **Lossless remux & large file helper**: Fast streamcopy remux plus desktop FFmpeg commands for clips over 300 MB.

## Privacy

All analysis and encoding run locally in the browser using **MediaInfo** and **ffmpeg.wasm**.

---

<p align="center">
  <a href="https://github.com/91vrvd/framekeep/issues">Issues</a> ·
  <a href="https://github.com/91vrvd">91vrvd</a>
</p>
