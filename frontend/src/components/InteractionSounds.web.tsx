import { useEffect } from "react";

const INTERACTIVE_SELECTOR = 'button, a, [role="button"], [role="tab"], [role="radio"]';

type WebAudioWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

let audioContext: AudioContext | null = null;
let lastPlayedAt = 0;

const SOUND_PALETTE = [
  { frequencies: [392, 523.25], spacing: 0.06, duration: 0.27, wave: "sine" as OscillatorType },
  { frequencies: [440, 554.37, 659.25], spacing: 0.045, duration: 0.3, wave: "triangle" as OscillatorType },
  { frequencies: [523.25, 659.25], spacing: 0.075, duration: 0.25, wave: "sine" as OscillatorType },
  { frequencies: [349.23, 440, 523.25], spacing: 0.055, duration: 0.32, wave: "triangle" as OscillatorType },
];

function soundIndexFor(control: Element) {
  const identity = `${control.getAttribute("aria-label") || ""}:${control.textContent || ""}:${control.getAttribute("role") || control.tagName}`;
  let hash = 0;
  for (let index = 0; index < identity.length; index += 1) hash = (hash * 31 + identity.charCodeAt(index)) >>> 0;
  return hash % SOUND_PALETTE.length;
}

function playCalmChime(soundIndex: number) {
  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < 70) return;
  lastPlayedAt = nowMs;

  const AudioContextClass = window.AudioContext || (window as WebAudioWindow).webkitAudioContext;
  if (!AudioContextClass) return;

  audioContext ??= new AudioContextClass();
  if (audioContext.state === "suspended") void audioContext.resume();

  const sound = SOUND_PALETTE[soundIndex] || SOUND_PALETTE[0];
  const start = audioContext.currentTime + 0.008;
  const master = audioContext.createGain();
  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(0.03, start + 0.018);
  master.gain.exponentialRampToValueAtTime(0.0001, start + sound.duration + 0.08);
  master.connect(audioContext.destination);

  sound.frequencies.forEach((frequency, index) => {
    const tone = audioContext!.createOscillator();
    const toneGain = audioContext!.createGain();
    const offset = index * sound.spacing;

    tone.type = index === 0 ? "sine" : sound.wave;
    tone.frequency.setValueAtTime(frequency, start + offset);
    toneGain.gain.setValueAtTime(index === 0 ? 0.68 : 0.24, start + offset);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, start + offset + sound.duration);
    tone.connect(toneGain);
    toneGain.connect(master);
    tone.start(start + offset);
    tone.stop(start + offset + sound.duration + 0.01);
  });
}

export function InteractionSounds() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const control = target.closest(INTERACTIVE_SELECTOR);
      if (!control || control.matches(':disabled, [aria-disabled="true"]')) return;
      playCalmChime(soundIndexFor(control));
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
