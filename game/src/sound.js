// All sound is synthesized in code with WebAudio — a whistle, a kick thump and
// a goal cheer — so the game ships no audio files and never touches the net.
// Every call is guarded: in a headless screenshot run there may be no audio
// device at all, and a silent game must never throw.
export function createSound() {
  let ctx = null;
  let muted = false;
  let unlocked = false; // set only by a user gesture, so the context is never
  // created (and Chrome never warns) before the player has kicked off.

  function audio() {
    if (muted || ctx || !unlocked) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = audio();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, ac.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + dur);
      osc.connect(g).connect(ac.destination);
      osc.start(ac.currentTime + when);
      osc.stop(ac.currentTime + when + dur + 0.02);
    } catch {
      // A denied or suspended context must not stop the game.
    }
  }

  function noise(dur, gain, lowpass) {
    const ac = audio();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const g = ac.createGain();
      g.gain.value = gain;
      src.connect(filter).connect(g).connect(ac.destination);
      src.start();
    } catch {
      // See above: never let sound break play.
    }
  }

  return {
    unlock() {
      unlocked = true;
      const ac = audio();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    kick(power = 1) {
      tone(150 + power * 60, 0.09, 'sine', 0.25 * power);
      noise(0.05, 0.12 * power, 900);
    },
    pass() {
      tone(320, 0.06, 'triangle', 0.12);
    },
    whistle(long = false) {
      tone(2350, long ? 0.5 : 0.16, 'square', 0.08);
      tone(2350, long ? 0.5 : 0.16, 'square', 0.08, long ? 0.55 : 0.2);
      if (long) tone(2350, 0.5, 'square', 0.08, 1.1);
    },
    goal() {
      // A rising cheer: crowd noise plus a little major arpeggio.
      noise(1.4, 0.22, 2400);
      tone(523, 0.5, 'triangle', 0.14, 0);
      tone(659, 0.5, 'triangle', 0.14, 0.12);
      tone(784, 0.7, 'triangle', 0.16, 0.24);
    },
    bounce() {
      tone(95, 0.05, 'sine', 0.1);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
