import { AudioPlayer, Sound, Storage, signal } from "nsh";

const SAMPLE_RATE = 44100;

interface ToneSpec {
  hz: number;
  duration: number;
  delay?: number;
  gain?: number;
}

function encodeMonoWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Uint8Array {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, Math.round(clamped * 32767), true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

function makeTriangleWav(tones: ToneSpec[]): Uint8Array {
  let totalSec = 0;
  for (const t of tones) totalSec = Math.max(totalSec, (t.delay ?? 0) + t.duration);
  const totalSamples = Math.max(1, Math.ceil(totalSec * SAMPLE_RATE));
  const buf = new Float32Array(totalSamples);

  for (const tone of tones) {
    const startSample = Math.floor((tone.delay ?? 0) * SAMPLE_RATE);
    const len = Math.max(1, Math.floor(tone.duration * SAMPLE_RATE));
    const gain = tone.gain ?? 0.22;
    // Match Web Audio exponentialRampToValueAtTime(0.0001) decay curve.
    const decayRate = Math.log(0.0001 / 0.13) / len;
    const fadeIn = Math.min(48, Math.floor(len * 0.15));

    for (let i = 0; i < len && startSample + i < totalSamples; i++) {
      const phase = ((i * tone.hz) / SAMPLE_RATE) % 1;
      const tri = 4 * Math.abs(phase - 0.5) - 1;
      const attack = i < fadeIn ? i / fadeIn : 1;
      const env = gain * attack * Math.exp(decayRate * i);
      buf[startSample + i] += tri * env;
    }
  }
  return encodeMonoWav(buf);
}

function makeRollLoopWav(): Uint8Array {
  // Exact 440-sample period (~100.23 Hz) repeated 100 times for a click-free loop.
  const period = 440;
  const cycles = 100;
  const buf = new Float32Array(period * cycles);
  for (let i = 0; i < buf.length; i++) {
    const phase = (i % period) / period;
    const saw = 2 * phase - 1;
    // Light one-pole smoothing softens harsh aliasing on high frequencies.
    buf[i] = saw * 0.14;
  }
  for (let i = 1; i < buf.length; i++) {
    buf[i] = buf[i - 1] * 0.65 + buf[i] * 0.35;
  }
  return encodeMonoWav(buf);
}

type SoundMap = {
  tick?: Sound;
  maxPull?: Sound;
  lock?: Sound;
  launch?: Sound;
  win?: Sound;
  lose?: Sound;
  toggle?: Sound;
};

export const soundEnabled = signal(true);

const sounds: SoundMap = {};
let rollPlayer: AudioPlayer | undefined;
let rollUrl: string | undefined;
let rollPlaying = false;
let initialized = false;

export async function initAudio(): Promise<void> {
  if (initialized) return;
  initialized = true;

  const saved = await Storage.getItem("sound").catch(() => null);
  if (saved === "off") soundEnabled.set(false);

  const available = await Sound.available().catch(() => false);
  if (!available) return;

  const entries: Array<[keyof SoundMap, Uint8Array]> = [
    ["tick", makeTriangleWav([{ hz: 920, duration: 0.035 }])],
    ["maxPull", makeTriangleWav([{ hz: 520, duration: 0.12 }])],
    [
      "lock",
      makeTriangleWav([
        { hz: 1050, duration: 0.035, delay: 0 },
        { hz: 560, duration: 0.09, delay: 0.035 },
      ]),
    ],
    ["launch", makeTriangleWav([{ hz: 340, duration: 0.08 }])],
    [
      "win",
      makeTriangleWav([
        { hz: 660, duration: 0.22, delay: 0 },
        { hz: 988, duration: 0.35, delay: 0.105 },
      ]),
    ],
    [
      "lose",
      makeTriangleWav([
        { hz: 294, duration: 0.22, delay: 0 },
        { hz: 220, duration: 0.35, delay: 0.105 },
      ]),
    ],
    ["toggle", makeTriangleWav([{ hz: 740, duration: 0.15 }])],
  ];

  await Promise.all(
    entries.map(async ([key, wav]) => {
      try {
        sounds[key] = await Sound.load(wav);
      } catch {
        // Ignore unavailable audio backends (e.g. headless test runner).
      }
    }),
  );

  try {
    const rollWav = makeRollLoopWav();
    rollUrl = URL.createObjectURL(new Blob([rollWav], { type: "audio/wav" }));
    rollPlayer = new AudioPlayer(rollUrl, { loop: true, volume: 0, rate: 0.5 });
    rollPlayer.preload();
  } catch {
    rollPlayer = undefined;
  }
}

export function toggleSound(): void {
  const next = !soundEnabled();
  soundEnabled.set(next);
  void Storage.setItem("sound", next ? "on" : "off").catch(() => {});
  if (!next) {
    updateRoll(0);
  } else {
    sounds.toggle?.play({ volume: 1 });
  }
}

export function playTick(): void {
  if (!soundEnabled()) return;
  sounds.tick?.play({ volume: 1 });
}

export function playMaxPull(): void {
  if (!soundEnabled()) return;
  sounds.maxPull?.play({ volume: 1 });
}

export function playLock(): void {
  if (!soundEnabled()) return;
  sounds.lock?.play({ volume: 1 });
}

export function playLaunch(): void {
  if (!soundEnabled()) return;
  sounds.launch?.play({ volume: 1 });
}

export function playFinish(crossed: boolean): void {
  if (!soundEnabled()) return;
  (crossed ? sounds.win : sounds.lose)?.play({ volume: 1 });
}

export function updateRoll(speed: number): void {
  if (!rollPlayer) return;
  if (!soundEnabled() || speed <= 0.002) {
    if (rollPlaying) {
      rollPlayer.pause();
      rollPlaying = false;
    }
    return;
  }
  const targetHz = 32 + speed * 110;
  rollPlayer.rate = Math.max(0.5, Math.min(2, targetHz / 100.23));
  rollPlayer.volume = Math.max(0, Math.min(1, speed * 0.24));
  if (!rollPlaying) {
    rollPlaying = true;
    void rollPlayer.play().catch(() => {
      rollPlaying = false;
    });
  }
}

export function disposeAudio(): void {
  updateRoll(0);
  rollPlayer?.dispose();
  rollPlayer = undefined;
  if (rollUrl) {
    URL.revokeObjectURL(rollUrl);
    rollUrl = undefined;
  }
  for (const key of Object.keys(sounds) as Array<keyof SoundMap>) {
    sounds[key]?.dispose();
    delete sounds[key];
  }
  initialized = false;
}
