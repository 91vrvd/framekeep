# 帧留 Framekeep

浏览器本地 60 帧视频检测、防 iOS 相册自动降帧导入、抖音 60 帧专用（CFR）导出工作台。

- **在线使用**：https://91vrvd.github.io/framekeep/
- **隐私安全**：MediaInfo 与 ffmpeg.wasm 全部在当前设备浏览器内运行，视频原片不会上传到任何服务器。

## 核心功能

1. **防 iOS Safari 自动压成 30 帧**：主导入区采用无 `accept` 限制的原生文件直读，配合 iPhone「存储到文件 → 选取文件」1:1 透传原片字节；并内置 AVC 30fps 疑似被系统转码预警。
2. **抖音 60 帧专用（CFR 锁帧）**：将 iPhone 59.94/59.96 VFR 洗成 `1080P · 恒定 60fps (CFR) · H.264 High · BT.709 SDR · 受控码率上限 · GOP 60 · AAC 48kHz 192k · +faststart`；HDR / 杜比视界原片支持自动映射为标准 BT.709 SDR。
3. **无损转封装 & 源时间戳高兼容模式**：支持 streamcopy 快速换壳，超过 300 MB 大视频提供电脑端 FFmpeg 一键命令。
