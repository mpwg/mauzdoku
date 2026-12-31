// SPDX-License-Identifier: AGPL-3.0-or-later
// Short gesture sounds synthesized on demand. One envelope per interaction.
let audio: AudioContext | undefined;
export function sound(kind: "mark" | "place" | "wrong" | "won" | "switch", volume: number) {
  if (!volume) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const [start, end, length] = {
      mark: [530, 270, 0.055],
      place: [390, 780, 0.145],
      wrong: [220, 94, 0.22],
      won: [430, 1130, 0.38],
      switch: [780, 520, 0.08],
    }[kind];
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      now = audio.currentTime;
    osc.type = kind === "wrong" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(end, now + length * 0.75);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.0016 * volume, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(now);
    osc.stop(now + length);
  } catch {
    /* Continue silently when the browser restricts audio. */
  }
}
