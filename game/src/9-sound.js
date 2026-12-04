// 9-sound.js — tiny WebAudio blips for the live game (Tahap 3, item 14).
//
// Bank chime, heat alarm, scan tick, buy blip. No loop, no music, all
// quiet (gain ≤ 0.12). The module is render-side only: it READS sim
// state (bankedTotal, heat) and never writes it, so it cannot change
// determinism, probes, or staged shots — the tick never runs in shot
// mode, so shots stay byte-identical. Everything is guarded: if the
// AudioContext cannot be created (headless, blocked autoplay) the
// blips silently stay off and the game plays exactly as before.
// The context is created lazily on the first real input (a key or a
// click), never at boot, so it never fires before a user gesture.
export function createSound() {
  let ctx = null;
  let tried = false;

  /** Create (or resume) the context. Safe to call every tick. */
  function unlock() {
    if (ctx || tried) return;
    tried = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      ctx = null;
    }
  }

  /** One short tone: frequency, seconds, wave, gain. */
  function tone(freq, dur, type, gain, when = 0) {
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Audio must never break the game loop.
    }
  }

  return {
    unlock,
    /** Two-note chime when fuel banks at the rim. */
    bank() { tone(660, 0.1, 'sine', 0.1); tone(880, 0.14, 'sine', 0.1, 0.09); },
    /** Low buzz the moment heat crosses 85 (one per crossing). */
    alarm() { tone(180, 0.16, 'square', 0.06); },
    /** Short tick when a site scan lands. */
    scan() { tone(1200, 0.05, 'sine', 0.07); },
    /** Single note when an upgrade purchase lands. */
    buy() { tone(520, 0.09, 'triangle', 0.09); },
  };
}
