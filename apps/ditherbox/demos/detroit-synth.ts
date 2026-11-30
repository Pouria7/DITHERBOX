import type { ProjectData } from '@anaspect/ditherbox-engine';
import projectJson from './projects/detroit-313.ditherbox.json';
import { mountDemoLoop } from './shared';

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement;
const audioEl = document.getElementById('deck-audio') as HTMLAudioElement;
const mp3Btn = document.getElementById('mp3-btn') as HTMLButtonElement;
const loadMp3Btn = document.getElementById('load-mp3-btn') as HTMLButtonElement;
const mp3FileInput = document.getElementById('mp3-file') as HTMLInputElement;
const visualBtn = document.getElementById('visual-btn') as HTMLButtonElement;
const trackNameEl = document.getElementById('track-name')!;
const timeReadout = document.getElementById('time-readout')!;
const seekRange = document.getElementById('seek-range') as HTMLInputElement;
const audioStatus = document.getElementById('audio-status')!;
const telemetryReadout = document.getElementById('telemetry-readout')!;
const gainRange = document.getElementById('gain-range') as HTMLInputElement;
const gainVal = document.getElementById('gain-val')!;
const meterStrip = document.getElementById('meter-strip')!;
const apiSnippetEl = document.getElementById('api-snippet')!;

const barEls: HTMLDivElement[] = [];
for (let i = 0; i < 16; i++) {
  const bar = document.createElement('div');
  bar.className = 'eq-bar';
  meterStrip.appendChild(bar);
  barEls.push(bar);
}

let audioCtx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let bins = new Uint8Array(64);
let reactivityGain = 1.0;
let customBlobUrl: string | null = null;
let scrubbing = false;

function renderSnippet(rgbDist = 6, waveAmp = 0.014, discScale = 1): void {
  apiSnippetEl.textContent =
`import json from './detroit-313.ditherbox.json';
engine.load(json);

// High-frequency 60fps MP3 telemetry
engine.update('layers.#lyr-chain.effects.#fx-rgb.params.distance', ${rgbDist.toFixed(1)}, { silent: true });
engine.update('layers.#lyr-chain.effects.#fx-wave.params.amplitude', ${waveAmp.toFixed(3)}, { silent: true });
engine.update('layers.#lyr-orb.transform.scaleX', ${discScale.toFixed(2)}, { silent: true });`;
}

renderSnippet();

function ensureAudioGraph(): void {
  if (audioCtx) return;
  audioCtx = new AudioContext();
  const source = audioCtx.createMediaElementSource(audioEl);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 128;
  analyser.smoothingTimeConstant = 0.72;
  source.connect(analyser);
  analyser.connect(audioCtx.destination);
  bins = new Uint8Array(analyser.frequencyBinCount);
}

const { engine } = mountDemoLoop(
  canvas,
  projectJson as unknown as ProjectData,
  (_dt, eng) => {
    const isPlayingAudio = !audioEl.paused && !audioEl.ended;
    if (analyser && isPlayingAudio) {
      analyser.getByteFrequencyData(bins);
      let bassSum = 0;
      for (let i = 0; i < 4; i++) bassSum += bins[i] ?? 0;
      let midSum = 0;
      for (let i = 4; i < 16; i++) midSum += bins[i] ?? 0;

      const bass = bassSum / (4 * 255);
      const mid = midSum / (12 * 255);

      for (let i = 0; i < barEls.length; i++) {
        const level = (bins[i] ?? 0) / 255;
        barEls[i]!.style.height = `${Math.max(8, Math.round(level * 100))}%`;
      }

      const drive = Math.min(1.6, bass * reactivityGain);
      const rgbDist = 4 + drive * 42;
      const waveAmp = 0.008 + Math.min(1, mid * reactivityGain) * 0.05;
      const discScale = 1 + drive * 0.3;

      eng.update('layers.#lyr-chain.effects.#fx-rgb.params.distance', rgbDist, { silent: true });
      eng.update('layers.#lyr-chain.effects.#fx-wave.params.amplitude', waveAmp, { silent: true });
      eng.update('layers.#lyr-orb.transform.scaleX', discScale, { silent: true });
      eng.update('layers.#lyr-orb.transform.scaleY', discScale, { silent: true });

      telemetryReadout.textContent = `BASS ${bass.toFixed(2)} · RGB ${Math.round(rgbDist)}PX`;
      renderSnippet(rgbDist, waveAmp, discScale);
    } else {
      for (const bar of barEls) bar.style.height = '8%';
    }

    const dur = audioEl.duration;
    timeReadout.textContent = `${fmtTime(audioEl.currentTime)} / ${fmtTime(dur)}`;
    if (!scrubbing && Number.isFinite(dur) && dur > 0) {
      seekRange.value = String((audioEl.currentTime / dur) * 100);
    }
  }
);

async function toggleMp3Playback(): Promise<void> {
  if (!audioEl.paused) {
    audioEl.pause();
    mp3Btn.textContent = 'PLAY MP3';
    mp3Btn.classList.remove('is-active');
    audioStatus.textContent = 'MP3 DECK · PAUSED';
    engine.update('layers.#lyr-chain.effects.#fx-rgb.params.distance', 6, { silent: true });
    engine.update('layers.#lyr-chain.effects.#fx-wave.params.amplitude', 0.014, { silent: true });
    engine.update('layers.#lyr-orb.transform.scaleX', 1, { silent: true });
    engine.update('layers.#lyr-orb.transform.scaleY', 1, { silent: true });
    telemetryReadout.textContent = 'BASS 0.00 · RGB 6PX';
    renderSnippet();
    return;
  }

  ensureAudioGraph();
  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  await audioEl.play();
  mp3Btn.textContent = 'PAUSE MP3';
  mp3Btn.classList.add('is-active');
  audioStatus.textContent = 'MP3 DECK · PLAYING LIVE';
}

mp3Btn.addEventListener('click', () => {
  void toggleMp3Playback().catch((err) => {
    audioStatus.textContent = err instanceof Error ? err.message : 'AUDIO PLAYBACK ERROR';
  });
});

loadMp3Btn.addEventListener('click', () => mp3FileInput.click());

mp3FileInput.addEventListener('change', () => {
  const file = mp3FileInput.files?.[0];
  if (!file) return;
  if (customBlobUrl) URL.revokeObjectURL(customBlobUrl);
  customBlobUrl = URL.createObjectURL(file);
  audioEl.src = customBlobUrl;
  trackNameEl.textContent = file.name.toUpperCase();
  void toggleMp3Playback();
  mp3FileInput.value = '';
});

seekRange.addEventListener('pointerdown', () => (scrubbing = true));
seekRange.addEventListener('pointerup', () => (scrubbing = false));
seekRange.addEventListener('input', () => {
  const dur = audioEl.duration;
  if (Number.isFinite(dur) && dur > 0) {
    audioEl.currentTime = (Number(seekRange.value) / 100) * dur;
  }
});

visualBtn.addEventListener('click', () => {
  if (engine.isPlaying()) {
    engine.pause();
    visualBtn.textContent = 'PLAY VISUALS';
    visualBtn.classList.remove('is-active');
  } else {
    engine.play();
    visualBtn.textContent = 'PAUSE VISUALS';
    visualBtn.classList.add('is-active');
  }
});

gainRange.addEventListener('input', () => {
  reactivityGain = Number(gainRange.value);
  gainVal.textContent = `${reactivityGain.toFixed(2)}×`;
});
