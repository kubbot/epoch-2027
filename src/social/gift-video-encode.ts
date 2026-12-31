// Kept in a lazy chunk so the interactive show never initializes a muxer.
import {
  AudioBufferSource, BufferSource, BufferTarget, CanvasSource, EncodedAudioPacketSource,
  EncodedPacketSink, Input, MP4, Mp4OutputFormat, Output, WebMOutputFormat,
  canEncodeAudio, canEncodeVideo,
} from 'mediabunny';
import { checkExport, GIFT_FPS, GIFT_FRAMES, type GiftVideoOptions } from './gift-video';

export async function selectProfile(maxWidth: number) {
  for (const codec of ['avc', 'vp9'] as const) {
    if (codec === 'vp9' && !(await canEncodeAudio('opus', { numberOfChannels: 2, sampleRate: 48000 }))) continue;
    for (const width of [1080, 720]) {
      if (width > maxWidth) continue;
      const options = { width, height: width * 16 / 9, frameRate: GIFT_FPS, bitrate: width === 1080 ? 18e6 : 9e6 };
      if (await canEncodeVideo(codec, options)) return { ...options, codec };
    }
  }
  throw new Error('gift-codec-unavailable');
}

// The source is a fixed stereo mix from the film. Copy its AAC packets so
// even browsers without an AAC encoder can produce a full-quality MP4.
async function writeMusic(source: AudioBufferSource | EncodedAudioPacketSource,
  bytes: ArrayBuffer, signal: AbortSignal) {
  if (source instanceof AudioBufferSource) {
    const ctx = new OfflineAudioContext(2, 1, 48000);
    const music = await ctx.decodeAudioData(bytes);
    checkExport(signal);
    await source.add(music);
  } else {
    const input = new Input({ formats: [MP4], source: new BufferSource(bytes) });
    try {
      const track = await input.getPrimaryAudioTrack();
      const decoderConfig = await track?.getDecoderConfig();
      if (!track || !decoderConfig) throw new Error('gift-audio-invalid');
      const sink = new EncodedPacketSink(track);
      let first = true;
      for await (const packet of sink.packets()) {
        checkExport(signal);
        if (packet.timestamp < 0) continue; // encoder priming
        await source.add(packet, first ? { decoderConfig } : undefined);
        first = false;
      }
      if (first) throw new Error('gift-audio-empty');
    } finally {
      input.dispose();
    }
  }
  source.close();
}

export async function encode(canvas: HTMLCanvasElement, profile: Awaited<ReturnType<typeof selectProfile>>,
  music: ArrayBuffer, { signal, onProgress }: GiftVideoOptions, draw: (frame: number) => void) {
  const mp4 = profile.codec === 'avc';
  const target = new BufferTarget();
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target,
  });
  const video = new CanvasSource(canvas, {
    codec: profile.codec, bitrate: profile.bitrate, keyFrameInterval: 1, latencyMode: 'quality',
  });
  const audio = mp4 ? new EncodedAudioPacketSource('aac') : new AudioBufferSource({ codec: 'opus', bitrate: 160000 });
  output.addVideoTrack(video, { frameRate: GIFT_FPS });
  output.addAudioTrack(audio);
  output.setMetadataTags({ title: 'EPOCH 2027', comment: 'CUBXXW · https://epoch-2027.netlify.app/photography.html' });
  const cancel = () => { if (output.state === 'started') void output.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    checkExport(signal);
    await output.start();
    await writeMusic(audio, music, signal);
    for (let i = 0; i < GIFT_FRAMES; i++) {
      checkExport(signal);
      draw(i);
      await video.add(i / GIFT_FPS, 1 / GIFT_FPS);
      if (i % 4 === 0) {
        onProgress(.08 + .91 * (i + 1) / GIFT_FRAMES);
        // An encoder may resolve immediately for several successive frames.
        // Yield the main thread for UI events, especially cancel on mobile.
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    video.close();
    checkExport(signal);
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error('gift-encoding-empty');
    const extension = mp4 ? 'mp4' : 'webm';
    return new File([target.buffer], 'EPOCH-2027.' + extension, { type: 'video/' + extension });
  } catch (error) {
    cancel();
    checkExport(signal);
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
