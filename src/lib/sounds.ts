import type { FocusSoundId } from '../types/xelup';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.22
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

export function playFocusSound(soundId: FocusSoundId) {
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (soundId) {
    case 'zen_bell':
      playTone(ctx, 528, 0, 1.4, 'sine', 0.24);
      playTone(ctx, 1056, 0, 0.8, 'sine', 0.08);
      break;
    case 'soft_chime':
      playTone(ctx, 659.25, 0, 0.6, 'sine', 0.18);
      playTone(ctx, 880, 0.16, 0.8, 'sine', 0.18);
      break;
    case 'tibetan_gong':
      playTone(ctx, 196, 0, 1.8, 'triangle', 0.26);
      playTone(ctx, 392, 0.02, 1.2, 'sine', 0.12);
      break;
    case 'crystal_ping':
      playTone(ctx, 1318.5, 0, 0.55, 'sine', 0.18);
      playTone(ctx, 1760, 0.1, 0.5, 'sine', 0.12);
      break;
    case 'major_chord':
      playTone(ctx, 523.25, 0, 0.9, 'sine', 0.15);
      playTone(ctx, 659.25, 0.05, 0.9, 'sine', 0.14);
      playTone(ctx, 783.99, 0.1, 1.0, 'sine', 0.14);
      break;
    case 'marimba_drop':
      playTone(ctx, 440, 0, 0.35, 'triangle', 0.22);
      playTone(ctx, 554.37, 0.15, 0.35, 'triangle', 0.22);
      playTone(ctx, 659.25, 0.3, 0.5, 'triangle', 0.22);
      break;
    case 'starlight':
      playTone(ctx, 587.33, 0, 0.4, 'sine', 0.15);
      playTone(ctx, 739.99, 0.12, 0.4, 'sine', 0.15);
      playTone(ctx, 880, 0.24, 0.45, 'sine', 0.15);
      playTone(ctx, 1174.66, 0.36, 0.7, 'sine', 0.16);
      break;
    case 'clean_alert':
      playTone(ctx, 880, 0, 0.18, 'sine', 0.2);
      playTone(ctx, 880, 0.25, 0.22, 'sine', 0.2);
      break;
    case 'singing_bowl':
      playTone(ctx, 329.63, 0, 1.7, 'sine', 0.22);
      playTone(ctx, 659.25, 0.05, 1.3, 'sine', 0.1);
      break;
    case 'double_tone':
      playTone(ctx, 587.33, 0, 0.3, 'triangle', 0.2);
      playTone(ctx, 880, 0.18, 0.55, 'triangle', 0.2);
      break;
  }
}
