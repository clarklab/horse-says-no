/* HORSE SAYS NO -- the actual voice of the horse.
   Browser speech synth, pitched and stretched into nonsense. */
(function () {
  const HSN = (window.HSN = window.HSN || {});

  const NOS = {
    soft: ['no', 'nope', 'no thank you', 'mmm, no', 'nah', 'no?', 'not that one', 'noooo'],
    mid: ['no', 'no no no', 'nnnope', 'absolutely not', 'no. no. no.', 'incorrect. no.',
      'the horse says no', 'nnnno', 'denied', 'no way, pardner'],
    hard: ['NO!', 'NOOOOO', 'no no no no no', 'HARD NO', 'NEIGH... NO', 'NO! NO! NO!',
      'that is a no from the horse', 'NOPE NOPE NOPE', 'NOOO WAY'],
  };
  const YES = ['...yes', 'yes?! fine. yes.', 'ugh. yes.', 'correct. i hate it.', 'yes, but no'];
  const TAUNT = ['no', 'still no', 'nope', 'try again. no.', 'wrong. obviously.', 'no dice',
    'the ball says no too', 'have you considered no'];

  const V = {
    on: true,
    count: 0,
    _q: 0,
    voices: [],
    voice: null,
    supported: typeof window.speechSynthesis !== 'undefined',

    load() {
      if (!V.supported) return;
      const all = window.speechSynthesis.getVoices() || [];
      // Prefer local English voices; the weirder the better.
      const en = all.filter((v) => /^en/i.test(v.lang));
      V.voices = (en.length ? en : all).slice(0, 24);
      if (!V.voice && V.voices.length) V.voice = V.voices[0];
    },

    warm() {
      if (!V.supported) return;
      V.load();
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0.01;
        window.speechSynthesis.speak(u);
      } catch (e) { /* some browsers are shy */ }
    },

    say(text, o) {
      o = o || {};
      if (!V.on) return;
      if (!V.supported || !V.voices.length) {
        HSN.AUDIO.sfx.synthNo(o.pitch || 1);
        return;
      }
      try {
        const ss = window.speechSynthesis;
        // The horse is enthusiastic. Keep the backlog to two so the NOs stay in
        // step with what is happening on screen.
        if (o.cut || V._q >= 2) { ss.cancel(); V._q = 0; }
        const u = new SpeechSynthesisUtterance(text);
        u.onend = u.onerror = () => { V._q = Math.max(0, V._q - 1); };
        V._q++;
        u.voice = o.voice || V.voices[(Math.random() * V.voices.length) | 0];
        u.pitch = o.pitch === undefined ? 0.3 + Math.random() * 1.6 : o.pitch;
        u.rate = o.rate === undefined ? 0.65 + Math.random() * 0.95 : o.rate;
        u.volume = o.volume === undefined ? 1 : o.volume;
        ss.speak(u);
      } catch (e) {
        HSN.AUDIO.sfx.synthNo(o.pitch || 1);
      }
    },

    /* The main event. level: 0 soft, 1 mid, 2 hard. */
    no(level, o) {
      o = o || {};
      const bank = level >= 2 ? NOS.hard : level === 1 ? NOS.mid : NOS.soft;
      const line = bank[(Math.random() * bank.length) | 0];
      V.count++;
      V.say(line, Object.assign({
        pitch: level >= 2 ? 0.1 + Math.random() * 0.6 : 0.4 + Math.random() * 1.5,
        rate: level >= 2 ? 0.55 + Math.random() * 0.5 : 0.8 + Math.random() * 0.9,
      }, o));
      if (Math.random() < (level >= 2 ? 0.45 : 0.15)) HSN.AUDIO.sfx.whinny();
      return line;
    },
    taunt(o) {
      V.count++;
      V.say(TAUNT[(Math.random() * TAUNT.length) | 0], o);
    },
    yes(o) {
      V.say(YES[(Math.random() * YES.length) | 0], Object.assign({ pitch: 1.6, rate: 1.1 }, o));
    },
    line(text, o) { V.say(text, o); },
    cut() {
      V._q = 0;
      if (V.supported) try { window.speechSynthesis.cancel(); } catch (e) {}
    },
    setOn(v) {
      V.on = v;
      if (!v && V.supported) try { window.speechSynthesis.cancel(); } catch (e) {}
    },
  };

  if (V.supported) {
    V.load();
    window.speechSynthesis.onvoiceschanged = () => V.load();
  }

  HSN.VOICE = V;
})();
