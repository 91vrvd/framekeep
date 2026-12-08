'use strict';

const $ = (s) => document.querySelector(s);

let file = null;
let metadata = null;
let outputInfo = null;
let engine = null;
let mediaPromise = null;
let busy = false;
let sourceURL = null;
let outputURL = null;
let task = 0;
let lastPickSource = 'file';

const bytes = (n) => `${(n / 1048576).toFixed(1)} MB`;
const mbps = (bps) => (Number.isFinite(bps) && bps > 0 ? `${(bps / 1000000).toFixed(1)} Mbps` : '未知');
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(3).replace(/\.?0+$/, '') : '未知');
const near60 = (n) => n >= 59 && n <= 61;
const highFps = (n) => n >= 50;
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mobile = isIOS || /Android/i.test(navigator.userAgent);

function status(s) {
  $('#status').textContent = s;
}

function mode() {
  return $('input[name=mode]:checked').value;
}

function setBusy(value) {
  busy = value;
  $('#file-raw').disabled = value;
  $('#file').disabled = value;
  $('#demo').disabled = value;
  $('#modes').disabled = value;
  $('#douyin-res').disabled = value;
  $('#douyin-bitrate').disabled = value;
  $('#hdr-to-sdr').disabled = value;
  $('#resolution').disabled = value;
  $('#cancel').hidden = !value;
  updateButton();
}

function updateButton() {
  const b = $('#process');
  b.disabled = busy || !metadata;
  if (busy) {
    b.textContent = '正在本地处理，请保持页面打开…';
    return;
  }
  if (!metadata) {
    b.textContent = '导入视频后开始处理';
    return;
  }
  const m = mode();
  if (m === 'douyin60') {
    b.textContent = highFps(metadata.fps) ? '导出抖音 60 帧专用 MP4（CFR）' : '按原帧率导出抖音标准 MP4（CFR）';
  } else if (m === 'copy') {
    b.textContent = '保留原画质，无损转封装 MP4';
  } else {
    b.textContent = '高兼容导出 MP4（保留源时间戳）';
  }
}

function updateSubSettings() {
  const m = mode();
  $('#douyin-settings').hidden = m !== 'douyin60';
  $('#encode-settings').hidden = m !== 'encode';
  updateButton();
}

function mediainfo() {
  if (!mediaPromise) {
    mediaPromise = MediaInfo.mediaInfoFactory({
      format: 'object',
      locateFile: () => new URL('vendor/MediaInfoModule.wasm', location.href).href,
    }).catch((e) => {
      mediaPromise = null;
      throw e;
    });
  }
  return mediaPromise;
}

async function inspect(blob) {
  const mi = await mediainfo();
  const raw = await mi.analyzeData(
    blob.size,
    async (size, offset) => new Uint8Array(await blob.slice(offset, offset + size).arrayBuffer())
  );
  const tracks = raw.media?.track || [];
  const general = tracks.find((t) => t['@type'] === 'General') || tracks[0] || {};
  const v = tracks.find((t) => t['@type'] === 'Video');
  const a = tracks.filter((t) => t['@type'] === 'Audio');
  if (!v) {
    throw new Error('未识别到视频轨道，请选择完整的 MOV / MP4 视频文件。');
  }
  const transfer = String(v.transfer_characteristics || v.TransferCharacteristics || '');
  const duration = Number(v.Duration) || Number(general.Duration) || 0;
  const rawBitrate = Number(v.BitRate) || Number(general.OverallBitRate) || (duration > 0 ? (blob.size * 8) / duration : 0);
  const width = Number(v.Width) || 0;
  const height = Number(v.Height) || 0;
  const rotation = Number(v.Rotation) || 0;
  return {
    fps: Number(v.FrameRate) || 0,
    frames: Number(v.FrameCount) || 0,
    width,
    height,
    rotation,
    duration,
    codec: v.Format || '未知',
    codecId: v.CodecID || '',
    fpsMode: v.FrameRate_Mode || '未知',
    hdr: Boolean(v.HDR_Format) || /HLG|PQ|2084|ARIB/i.test(transfer),
    hdrLabel: v.HDR_Format || transfer || 'SDR',
    color: v.colour_primaries || '',
    audio: a.map((x) => x.Format).filter(Boolean),
    bitrate: rawBitrate,
    raw,
  };
}

function renderInfo(m) {
  $('#empty-metrics').hidden = true;
  $('#metrics').hidden = false;

  const fpsModeLabel = m.fpsMode === 'VFR' ? '可变帧率 (VFR)' : m.fpsMode === 'CFR' ? '恒定帧率 (CFR)' : m.fpsMode;
  const cells = [
    ['真实帧率', m.fps ? `${fmt(m.fps)} fps` : '未知'],
    ['帧率模式', fpsModeLabel],
    ['画面尺寸', `${m.width} × ${m.height}`],
    ['视频编码', m.codec],
    ['动态范围', m.hdr ? 'HDR' : 'SDR'],
    ['体积 / 码率', `${bytes(file.size)} · ${mbps(m.bitrate)}`],
  ];

  $('#metrics').replaceChildren(
    ...cells.map(([labelText, valText]) => {
      const d = document.createElement('div');
      d.className = 'metric';
      const label = document.createElement('small');
      label.textContent = labelText;
      const val = document.createElement('strong');
      val.textContent = valText;
      d.append(label, val);
      return d;
    })
  );

  // 智能侦测 iOS Safari 相册自动转码（HEVC 60fps -> AVC 30fps）
  const iosAlert = $('#ios-alert');
  const suspectedIOSTranscode =
    m.codec === 'AVC' &&
    m.fps >= 28.5 &&
    m.fps <= 31.5 &&
    (isIOS || lastPickSource === 'photos' || /^trim\.|^IMG_/i.test(file.name));

  if (suspectedIOSTranscode) {
    iosAlert.innerHTML =
      '<strong>⚠️ 疑似被 iPhone 相册自动压成了 30 帧！</strong>' +
      '当前读到的是 <b>AVC · ' + fmt(m.fps) + ' fps · ' + bytes(file.size) + '</b>。' +
      '如果你拍摄时确定是 60 帧，说明系统在交给网页前偷偷转码了。请先在相册点分享 → <b>「存储到文件」</b>，再点左侧上方大框选<b>「选取文件」</b>重新导入原片（或在照片选择器左下角点「选项」→ 格式改选「当前」）。';
    iosAlert.hidden = false;
  } else {
    iosAlert.hidden = true;
    iosAlert.textContent = '';
  }

  const notes = [];
  if (near60(m.fps)) {
    notes.push(`已读到真实 ${fmt(m.fps)} fps 高帧率原片！`);
  } else if (highFps(m.fps)) {
    notes.push(`原片帧率为 ${fmt(m.fps)} fps，导出时可锁定恒定 60 fps (CFR)。`);
  } else if (m.fps) {
    notes.push(`当前文件实际仅 ${fmt(m.fps)} fps（非 60 帧原片）；导出会保持原帧率，不会伪造 60 帧。`);
  } else {
    notes.push('帧率信息不完整，导出后须额外核对。');
  }

  if (m.fpsMode === 'VFR') {
    notes.push('原片为可变帧率 (VFR)，直接发抖音容易被降回 30 帧，强烈建议用「抖音 60 帧专用」洗成恒定 60 fps (CFR)。');
  }
  if (m.hdr) {
    notes.push('检测到 HDR / 杜比视界：直接传抖音容易发白过曝，建议保留下方「自动 HDR 转 SDR (Rec.709)」勾选。');
  }
  if (Math.max(m.width, m.height) > 1920) {
    notes.push('原片高于 1080P（如 4K）：抖音对 4K60 更容易二次压缩降帧，推荐选 1080P 输出。');
  }
  if (m.bitrate > 22_000_000) {
    notes.push(`原片码率偏高（${mbps(m.bitrate)}），建议用「抖音 60 帧专用」将码率上限控制在 14 Mbps 左右。`);
  }
  if (file.size > 300 * 1048576) {
    notes.push('超过网页 300 MB 导出上限，请展开下方电脑 FFmpeg 一键命令处理。');
  } else if (mobile && file.size > 100 * 1048576) {
    notes.push('文件大于 100 MB，手机浏览器重编码可能耗时较长或内存不足，大视频建议改用电脑。');
  }
  if (m.audio.length > 1) {
    notes.push('包含多条音轨，网页仅保留第一条音轨。');
  }

  $('#analysis').textContent = notes.join(' ');
  $('#analysis').hidden = false;
  $('#analysis').classList.toggle('warn', !near60(m.fps) || m.hdr || m.fpsMode === 'VFR' || Math.max(m.width, m.height) > 1920);
}

async function selectFile(f, isDemo = false, pickSource = 'file') {
  if (busy) return;
  const id = ++task;
  lastPickSource = pickSource;
  file = f;
  metadata = null;
  outputInfo = null;
  if (outputURL) {
    URL.revokeObjectURL(outputURL);
    outputURL = null;
  }
  $('#result').hidden = true;
  $('#ios-alert').hidden = true;
  setBusy(true);
  $('#cancel').hidden = true;
  status('正在本地读取真实帧率、VFR/CFR、码率与 HDR 信息…');

  try {
    const m = await inspect(f);
    if (id !== task) return;
    metadata = m;
    $('#filename').textContent = (isDemo ? '演示素材 · ' : '') + f.name;
    if (sourceURL) URL.revokeObjectURL(sourceURL);
    sourceURL = URL.createObjectURL(f);
    $('#preview').src = sourceURL;
    $('#source-preview').hidden = false;
    renderInfo(m);
    status(
      near60(m.fps)
        ? '检查完成：已拿到真实 60 帧原片！点下方按钮即可导出抖音 60 帧专用 MP4。'
        : '检查完成，请先确认上方真实帧率与提示，再开始导出。'
    );
  } catch (e) {
    $('#metrics').hidden = true;
    $('#analysis').hidden = true;
    $('#ios-alert').hidden = true;
    $('#empty-metrics').hidden = false;
    $('#empty-metrics').textContent = '读取失败，请重新选择完整的 MOV / MP4 文件';
    status(e.message || '视频读取失败，请重试。');
  } finally {
    if (id === task) setBusy(false);
  }
}

$('#file-raw').addEventListener('change', (e) => {
  const picked = e.target.files?.[0];
  e.target.value = '';
  if (picked) selectFile(picked, false, 'raw');
});

$('#file').addEventListener('change', (e) => {
  const picked = e.target.files?.[0];
  e.target.value = '';
  if (picked) selectFile(picked, false, 'photos');
});

$('#dropzone').addEventListener('keydown', (e) => {
  if (['Enter', ' '].includes(e.key) && !busy) {
    e.preventDefault();
    $('#file-raw').click();
  }
});

for (const type of ['dragenter', 'dragover']) {
  $('#dropzone').addEventListener(type, (e) => {
    e.preventDefault();
    if (!busy) $('#dropzone').classList.add('drag');
  });
}

for (const type of ['dragleave', 'drop']) {
  $('#dropzone').addEventListener(type, (e) => {
    e.preventDefault();
    $('#dropzone').classList.remove('drag');
    if (type === 'drop' && e.dataTransfer.files?.[0]) {
      selectFile(e.dataTransfer.files[0], false, 'drop');
    }
  });
}

document.querySelectorAll('input[name=mode]').forEach((el) =>
  el.addEventListener('change', () => {
    document.querySelectorAll('.mode').forEach((x) => {
      x.classList.toggle('active', x.querySelector('input').checked);
    });
    updateSubSettings();
  })
);

$('#demo').onclick = async () => {
  if (busy) return;
  $('#demo').disabled = true;
  try {
    const r = await fetch('demo.mp4');
    if (!r.ok) throw new Error();
    const b = await r.blob();
    await selectFile(new File([b], '演示_1080p_59.94fps.mp4', { type: 'video/mp4' }), true, 'demo');
  } catch {
    status('演示片加载失败，请选择自己的视频。');
  } finally {
    $('#demo').disabled = busy;
  }
};

async function getEngine(id) {
  if (engine?.loaded) return engine;
  const e = new FFmpegWASM.FFmpeg();
  engine = e;
  e.on('progress', ({ progress }) => {
    if (e === engine && busy) {
      $('#progress').value = Math.min(98, Math.max(0, progress * 100));
    }
  });
  status('首次使用：加载本地视频处理引擎（约 32 MB），原片不会上传…');
  const chunks = [];
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`vendor/core-${i}.bin`);
    if (!r.ok) throw new Error('处理引擎下载失败，请检查网络后重试。');
    chunks.push(await r.arrayBuffer());
    if (id !== task) throw new Error('已取消');
  }
  const wasmURL = URL.createObjectURL(new Blob(chunks, { type: 'application/wasm' }));
  try {
    await e.load({
      coreURL: new URL('vendor/ffmpeg-core.js', location.href).href,
      wasmURL,
    });
  } finally {
    URL.revokeObjectURL(wasmURL);
  }
  return e;
}

const SCALE_1080 =
  "scale=w='if(gte(iw,ih),min(1920,iw),min(1080,iw))':h='if(gte(iw,ih),min(1080,ih),min(1920,ih))':force_original_aspect_ratio=decrease:force_divisible_by=2";

const HDR_TONEMAP =
  'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';

const HDR_COLORSPACE = 'colorspace=all=bt709:iall=bt2020:fast=1,format=yuv420p';

function buildCommands(m, which, options) {
  const input = ['-i', 'input.mov', '-map', '0:v:0', '-map', '0:a:0?'];

  if (which === 'copy') {
    return [
      ...input,
      '-c', 'copy',
      ...(m.codec === 'HEVC' ? ['-tag:v', 'hvc1'] : []),
      '-movflags', '+faststart',
      'output.mp4',
    ];
  }

  if (which === 'douyin60') {
    const vf = [];
    if (m.hdr && options.hdrMode === 'tonemap') {
      vf.push(HDR_TONEMAP);
    } else if (m.hdr && options.hdrMode === 'colorspace') {
      vf.push(HDR_COLORSPACE);
    }
    if (options.res === '1080') {
      vf.push(SCALE_1080);
    }
    const maxrate = Number(options.maxrate) || 14;
    const lock60 = highFps(m.fps);
    const gop = lock60 ? '60' : String(Math.max(24, Math.round(m.fps || 30)));
    return [
      ...input,
      ...(vf.length ? ['-vf', vf.join(',')] : []),
      '-vsync', 'cfr',
      ...(lock60 ? ['-r', '60'] : []),
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level:v', '4.2',
      '-preset', 'veryfast',
      '-crf', '18',
      '-maxrate', `${maxrate}M`,
      '-bufsize', `${maxrate * 2}M`,
      '-g', gop,
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-c:a', 'aac',
      '-ar', '48000',
      '-b:a', '192k',
      '-movflags', '+faststart',
      'output.mp4',
    ];
  }

  // encode: 保留源时间戳的高兼容 SDR 导出
  return [
    ...input,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '17',
    '-pix_fmt', 'yuv420p',
    ...(options.res === '1080' ? ['-vf', SCALE_1080] : []),
    '-vsync', '0',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-movflags', '+faststart',
    'output.mp4',
  ];
}

$('#process').onclick = async () => {
  if (!file || !metadata || busy) return;
  const which = mode();

  if (file.size > 300 * 1048576) {
    status('超过网页 300 MB 导出上限。请展开下方电脑 FFmpeg 一键命令处理，避免浏览器内存不足。');
    return;
  }
  if (which === 'encode' && metadata.hdr) {
    status('此模式仅支持 SDR。HDR / 杜比视界请改用上方「抖音 60 帧专用（自动 HDR 转 SDR）」或「原画质转封装」。');
    return;
  }
  if (
    which === 'copy' &&
    (!['AVC', 'HEVC', 'AV1', 'MPEG-4 Visual'].includes(metadata.codec) ||
      metadata.audio.some((a) => !['AAC', 'MPEG Audio', 'AC-3', 'E-AC-3', 'ALAC'].includes(a)))
  ) {
    status('此音视频编码直接转封装的 MP4 兼容性不确定，请改用「抖音 60 帧专用」重新编码。');
    return;
  }

  const options =
    which === 'douyin60'
      ? {
          res: $('#douyin-res').value,
          maxrate: $('#douyin-bitrate').value,
          hdrToSdr: $('#hdr-to-sdr').checked,
          hdrMode: $('#hdr-to-sdr').checked ? 'tonemap' : 'none',
        }
      : { res: $('#resolution').value };

  const id = ++task;
  setBusy(true);
  $('#result').hidden = true;
  $('#progress-area').hidden = false;
  $('#progress').value = 0;
  let e;
  let usedHdrFallback = false;

  try {
    e = await getEngine(id);
    if (id !== task) return;

    status('正在读取原片至设备内存…');
    await e.writeFile('input.mov', new Uint8Array(await file.arrayBuffer()));
    if (id !== task) return;

    if (which === 'copy') {
      status('正在无损复制音视频流，不重新编码…');
    } else if (which === 'douyin60') {
      status(
        metadata.hdr && options.hdrToSdr
          ? '正在执行 HDR→SDR 色调映射并锁定 CFR 60 帧编码，手机请保持页面在前台…'
          : '正在按抖音 60 帧标准编码（CFR + H.264 + 受控码率），手机请保持页面在前台…'
      );
    } else {
      status('正在本地高画质编码，保留源时间戳…');
    }

    let args = buildCommands(metadata, which, options);
    let code = await e.exec(args);

    // 二级回退：先尝试原生 colorspace BT.2020->BT.709，再尝试标准 8-bit BT.709 导出
    if (code !== 0 && which === 'douyin60' && metadata.hdr && options.hdrToSdr) {
      status('正在切换原生 BT.709 色彩映射继续导出抖音 60 帧 MP4…');
      args = buildCommands(metadata, which, { ...options, hdrMode: 'colorspace' });
      code = await e.exec(args);
      if (code !== 0) {
        usedHdrFallback = true;
        status('HDR 元数据不完整，切换兼容模式继续导出抖音 60 帧 MP4…');
        args = buildCommands(metadata, which, { ...options, hdrMode: 'none' });
        code = await e.exec(args);
      }
    }

    if (code !== 0) {
      throw new Error('导出失败：可能是编码不兼容或设备内存不足。大文件请展开下方电脑 FFmpeg 命令处理。');
    }

    status('正在核对导出文件的真实帧率、CFR 模式、码率与时长…');
    const data = await e.readFile('output.mp4');
    const blob = new Blob([data], { type: 'video/mp4' });
    const out = await inspect(blob);
    if (id !== task) return;

    let checks;
    if (which === 'douyin60') {
      const expect60 = highFps(metadata.fps);
      const fpsOK = expect60 ? near60(out.fps) : out.fps > 0 && Math.abs(metadata.fps - out.fps) < 0.5;
      const cfrOK = !out.fpsMode || out.fpsMode === 'CFR' || out.fpsMode === '未知';
      const durationOK = Math.abs(metadata.duration - out.duration) < Math.max(0.25, 4 / (metadata.fps || 30));
      const codecOK = out.codec === 'AVC';
      checks = { fpsOK, cfrOK, durationOK, codecOK };
      if (!fpsOK || !durationOK || !codecOK) {
        throw new Error('导出文件未通过抖音 60 帧参数核验，已停止提供下载。请保留原片或改用电脑 FFmpeg 处理。');
      }
    } else {
      const fpsOK = metadata.fps && out.fps && Math.abs(metadata.fps - out.fps) < 0.05;
      const durationOK = Math.abs(metadata.duration - out.duration) < Math.max(0.12, 2 / (metadata.fps || 30));
      const sourceSize = [metadata.width, metadata.height].sort((a, b) => a - b).join('x');
      const outSize = [out.width, out.height].sort((a, b) => a - b).join('x');
      const resolutionOK = which === 'encode' && options.res === '1080' ? true : sourceSize === outSize;
      const framesOK = !metadata.frames || !out.frames || metadata.frames === out.frames;
      const hdrOK = !metadata.hdr || out.hdr;
      checks = { fpsOK, durationOK, resolutionOK, framesOK, hdrOK };
      if (!fpsOK || !durationOK || !resolutionOK || !framesOK || !hdrOK) {
        throw new Error('导出参数未通过一致性检查，已停止提供下载。请保留原片并使用电脑处理。');
      }
    }

    if (outputURL) URL.revokeObjectURL(outputURL);
    outputURL = URL.createObjectURL(blob);
    const suffix =
      which === 'douyin60'
        ? highFps(metadata.fps)
          ? '_抖音60帧CFR'
          : '_抖音标准CFR'
        : which === 'copy'
        ? '_原画质转封装'
        : '_高兼容';
    const name = file.name.replace(/\.[^.]+$/, '') + suffix + '.mp4';
    $('#download').href = outputURL;
    $('#download').download = name;

    const outFpsMode = out.fpsMode === 'CFR' ? 'CFR 恒定帧率' : out.fpsMode === 'VFR' ? 'VFR 可变帧率' : out.fpsMode;
    $('#result-title').textContent =
      which === 'douyin60' && near60(out.fps)
        ? '导出完成 · 已符合抖音 60 帧标准'
        : '导出完成 · 参数检查通过';

    const summaryParts = [
      `${fmt(out.fps)} fps`,
      outFpsMode,
      `${out.width} × ${out.height}`,
      out.codec,
      out.hdr ? 'HDR' : 'SDR (BT.709)',
      `${mbps(out.bitrate)}`,
      bytes(blob.size),
    ];
    let extra = '';
    if (which === 'douyin60') {
      extra = usedHdrFallback
        ? '（已按兼容模式转为 8-bit SDR，请目视复查高光色彩）'
        : metadata.hdr && options.hdrToSdr
        ? '已完成 HDR → SDR 色调映射与 CFR 锁帧。'
        : '已完成 CFR 锁帧与受控码率封装，推荐通过抖音网页端创作者中心或手机开启「高清视频发布」上传。';
    } else if (which === 'copy') {
      extra = '音视频流直接复制，未重新编码。';
    } else {
      extra = '高质量有损编码，保留原始帧时间戳。';
    }
    $('#result-info').textContent = `${summaryParts.join(' · ')}。${extra}`;

    outputInfo = {
      createdAt: new Date().toISOString(),
      mode: which,
      options,
      usedHdrFallback,
      source: metadata,
      output: out,
      filename: name,
      size: blob.size,
      checks,
      note: '已完成本地文件参数核验；最终播放帧率受抖音服务端转码及观众网络/设备影响。',
    };

    $('#result').hidden = false;
    $('#progress').value = 100;
    status('文件已准备好！下载后请优先通过电脑抖音创作者中心上传，或在手机抖音开启「高清视频发布」。');
  } catch (err) {
    if (id === task) {
      status(err.message || '处理失败，请尝试电脑 FFmpeg 处理。');
      if (engine) {
        try {
          engine.terminate();
        } catch {}
        engine = null;
      }
    }
  } finally {
    if (id === task) {
      if (e?.loaded) {
        for (const n of ['input.mov', 'output.mp4']) {
          try {
            await e.deleteFile(n);
          } catch {}
        }
      }
      setBusy(false);
      $('#progress-area').hidden = true;
    }
  }
};

$('#cancel').onclick = () => {
  task++;
  if (engine) {
    try {
      engine.terminate();
    } catch {}
    engine = null;
  }
  setBusy(false);
  $('#progress-area').hidden = true;
  status('已取消，原文件未改动。');
};

$('#report').onclick = () => {
  if (!outputInfo) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(outputInfo, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = '帧留_检测报告.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

updateSubSettings();
