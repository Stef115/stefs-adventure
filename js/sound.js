// ---------- Sounds: alles im Browser erzeugt, keine Audiodateien. Die Musik steht in music.js ----------
const AUDIO_KEY = 'stefs-adventure-audio';       // gilt für alle Spielstände, deshalb nicht in game
const audioOn = { sound: true, music: true };
try { Object.assign(audioOn, JSON.parse(localStorage.getItem(AUDIO_KEY))); } catch { /* Standard behalten */ }

let audio = null, soundBus = null, musicBus = null, noiseBuffer = null, timbres = null, stringCache = {};

// Schaltung: soundBus und musicBus (die beiden Schalter) -> Summe und ein gemeinsamer Hall -> Kompressor -> Begrenzer
const REVERB = { seconds: 1.7, sound: .16, music: .3 };
const COMPRESSOR = { threshold: -16, knee: 14, ratio: 3.5, attack: .004, release: .22 };
const COMPRESSOR_MAKEUP = 1.55;      // so viel lauter macht der Kompressor von selbst, das wird wieder abgezogen
const CEILING = .86;                 // lauter wird es nie, ab LIMIT_FROM wird sanft abgerundet
const LIMIT_FROM = .5;
function connectAudio(context) {
  audio = context;
  stringCache = {};
  sailing = seaAir = null;
  soundBus = audio.createGain();
  musicBus = audio.createGain();
  soundBus.gain.value = audioOn.sound ? 1 : 0;
  musicBus.gain.value = audioOn.music ? 1 : 0;
  noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let n = 0; n < data.length; n++) data[n] = Math.random() * 2 - 1;

  const sum = audio.createGain(), compressor = audio.createDynamicsCompressor(), trim = audio.createGain(), limiter = audio.createWaveShaper();
  for (const name in COMPRESSOR) compressor[name].value = COMPRESSOR[name];
  trim.gain.value = 1 / COMPRESSOR_MAKEUP;
  limiter.curve = Float32Array.from({ length: 2049 }, (_, n) => {
    const x = n / 1024 - 1, over = Math.abs(x) - LIMIT_FROM, room = CEILING - LIMIT_FROM;
    return over < 0 ? x : Math.sign(x) * (LIMIT_FROM + room * Math.tanh(over / room));
  });
  sum.connect(compressor).connect(trim).connect(limiter).connect(audio.destination);
  const reverb = audio.createConvolver();
  reverb.buffer = reverbRoom();
  reverb.connect(sum);
  for (const [bus, amount] of [[soundBus, REVERB.sound], [musicBus, REVERB.music]]) {
    const send = audio.createGain();
    send.gain.value = amount;
    bus.connect(sum);
    bus.connect(send).connect(reverb);
  }

  // Klangfarben als Obertöne: Akkordeon, Flöte und Horn
  const overtones = (...parts) => audio.createPeriodicWave(new Float32Array(parts.length + 1), Float32Array.from([0, ...parts]));
  timbres = { reed: overtones(1, .55, .42, .3, .2, .13, .09, .05), flute: overtones(1, .2, .07, .02), horn: overtones(1, .62, .38, .2, .1, .05), bass: overtones(1, .4, .16, .06) };
}
// Hall: ein paar frühe Echos, danach ausklingendes Rauschen, das immer dumpfer wird
function reverbRoom() {
  const rate = audio.sampleRate, length = Math.floor(rate * REVERB.seconds), buffer = audio.createBuffer(2, length, rate);
  for (const side of [0, 1]) {
    const data = buffer.getChannelData(side);
    let low = 0;
    for (let n = 0; n < length; n++) {
      const t = n / length, open = .5 * (1 - t) ** 2 + .05;
      low += ((Math.random() * 2 - 1) - low) * open;
      data[n] = low * (1 - t) * Math.exp(-4.2 * t) * Math.min(1, n / (rate * .012));
    }
    for (const [at, loud] of [[.019, .5], [.037, .38], [.061, .28], [.093, .2]]) {
      const from = Math.floor(rate * (at + side * .006));
      for (let n = 0; n < 40; n++) data[from + n] += loud * Math.sin(Math.PI * n / 40) * .5;
    }
  }
  return buffer;
}

// Browser erlauben Ton erst nach der ersten Eingabe
function wakeAudio() {
  if (!audio && window.AudioContext) {
    connectAudio(new AudioContext());
    setInterval(() => { scheduleMusic(); playSeaAir(); }, 250);
  }
  if (audio && audio.state === 'suspended' && !document.hidden) audio.resume();
}
for (const type of ['pointerdown', 'keydown']) addEventListener(type, wakeAudio, true);
document.addEventListener('visibilitychange', () => {
  if (audio) document.hidden ? audio.suspend() : audio.resume();
});

// ---------- Bausteine ----------
const randBetween = (a, b) => a + Math.random() * (b - a);
const roughly = (amount = .06) => randBetween(1 - amount, 1 + amount);      // kleine Abweichung, damit nichts zweimal gleich klingt
const noteFreq = note => 440 * 2 ** ((note - 69) / 12);      // MIDI-Note, 69 = A4

// Ein Ton: weich ein- und ausgeblendet, bei to gleitet die Höhe dorthin
function tone(bus, start, { freq, to, length, volume, type = 'triangle', attack = .008 }) {
  const osc = audio.createOscillator(), gain = audio.createGain();
  if (timbres[type]) osc.setPeriodicWave(timbres[type]); else osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(gain).connect(bus);
  osc.start(start);
  osc.stop(start + length + .02);
}
// Rauschen durch einen Filter: Wasser, Wind oder Trommel. Bei to gleitet der Filter dorthin.
function noise(start, { freq, to, length, volume, attack = .01, type = 'lowpass', q = .7, bus = soundBus }) {
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = noiseBuffer;
  source.loop = true;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freq, start);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.value = 0;               // sonst rutscht je nach Rundung ein einzelner lauter Messwert durch: das knackt
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, start + length);
  source.connect(filter).connect(gain).connect(bus);
  source.start(start, Math.random() * 1.9);
  source.stop(start + length + .02);
}
function melody(start, notes, step, options) {
  notes.forEach((note, n) => tone(soundBus, start + n * step, { freq: noteFreq(note), ...options }));
}
// Filter vor dem Bus, z. B. für Holz, Stimmen und Grollen
function filterTo(type, freq, q = 1, bus = soundBus) {
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  filter.connect(bus);
  return filter;
}

// Gezupfte Saite (Karplus-Strong): ein Ausschlag läuft im Kreis und wird bei jeder Runde weicher.
// Pro fünf Halbtöne wird eine Saite berechnet, dazwischen läuft sie etwas schneller oder langsamer.
function stringSound(base) {
  const rate = audio.sampleRate, period = Math.round(rate / noteFreq(base)), length = Math.floor(rate * 2.2);
  const buffer = audio.createBuffer(1, length, rate), data = buffer.getChannelData(0), peak = Math.round(period * .22);
  let mean = 0;
  for (let n = 0; n < period; n++) mean += data[n] = n < peak ? n / peak : (period - n) / (period - peak);
  mean /= period;
  for (let n = 0; n < period; n++) data[n] -= mean;
  const keep = .5 * .001 ** (1 / (noteFreq(base) * 2.4));       // nach 2,4 Sekunden ist auch der Grundton still
  for (let n = period; n < length; n++) data[n] = keep * (data[n - period] + data[Math.max(0, n - period - 1)]);
  for (let n = 0; n < length; n++) data[n] *= Math.min(1, n / 60, (length - n) / (rate * .3));
  return { buffer, freq: rate / (period + .5) };
}
function pluckString(bus, start, note, length, volume) {
  const base = Math.max(33, 33 + Math.round((note - 33) / 5) * 5), string = stringCache[base] ||= stringSound(base);
  const source = audio.createBufferSource(), gain = audio.createGain();
  source.buffer = string.buffer;
  source.playbackRate.value = noteFreq(note) / string.freq;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.setTargetAtTime(0, start + length, .07);
  source.connect(gain).connect(bus);
  source.start(start);
  source.stop(start + length + .6);
}
// Gehaltener Ton: Flöte, Akkordeon, Horn oder Streicher. detune: ein Oszillator pro Eintrag, vibrato in Cent.
function heldTone(bus, start, { note, length, volume, type, attack = .04, release = .16, cutoff, detune = [0], vibrato = 0, slide = 0 }) {
  const gain = audio.createGain(), out = cutoff ? filterTo('lowpass', cutoff, .5, bus) : bus, end = start + length, stop = end + release * 2;
  gain.connect(out);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + Math.min(attack, length * .6));
  gain.gain.setTargetAtTime(volume * .72, start + Math.min(attack, length * .6), .35);
  gain.gain.setTargetAtTime(0, end, release / 4);
  let lfo = null;
  if (vibrato && length > .3) {
    const depth = audio.createGain();
    lfo = audio.createOscillator();
    lfo.frequency.value = randBetween(4.7, 5.5);
    depth.gain.setValueAtTime(0, start + .12);
    depth.gain.linearRampToValueAtTime(vibrato, start + .45);
    lfo.connect(depth);
    lfo.start(start);
    lfo.stop(stop);
    lfo.depth = depth;
  }
  for (const cents of detune) {
    const osc = audio.createOscillator();
    if (timbres[type]) osc.setPeriodicWave(timbres[type]); else osc.type = type;
    osc.frequency.value = noteFreq(note);
    osc.detune.setValueAtTime(cents + slide, start);
    if (slide) osc.detune.linearRampToValueAtTime(cents, start + .07);
    lfo?.depth.connect(osc.detune);
    osc.connect(gain);
    osc.start(start);
    osc.stop(stop);
  }
}

// ---------- Geräusche ----------
// Weicher gezupfter Ton: Grundton und leise Oktave, klingt sanft aus
function pluck(start, note, length, volume) {
  tone(soundBus, start, { freq: noteFreq(note), length, volume, type: 'sine', attack: .012 });
  tone(soundBus, start, { freq: noteFreq(note + 12), length: length * .5, volume: volume * .25, type: 'sine', attack: .012 });
}
const thump = (start, volume) => {
  const v = roughly(.07);
  tone(soundBus, start, { freq: 112 * v, to: 58 * v, length: .3, volume, type: 'sine', attack: .008 });
  noise(start, { freq: 420 * v, length: .09, volume: volume * .35 });
};
// Kleine Glocke oder Münze: leicht verstimmte Obertöne, die schnell verklingen
function bellTone(start, note, length, volume, bus = soundBus) {
  const freq = noteFreq(note);
  for (const [times, loud, long] of [[1, 1, 1], [2.01, .3, .6], [2.76, .16, .35]])
    tone(bus, start, { freq: freq * times, length: length * long, volume: volume * loud, type: 'sine', attack: .004 });
}
// Kanone: tiefer Schlag, kurzer Knall, dann Rauch, der über das Wasser rollt
function cannonSound(start, volume) {
  const v = roughly(.1);
  tone(soundBus, start, { freq: 104 * v, to: 36 * v, length: .5, volume: volume * .8, type: 'sine', attack: .005 });
  noise(start, { freq: 2300 * v, to: 700, length: .09, volume: volume * .6, attack: .003 });
  noise(start + .03, { freq: 520 * v, to: 130, length: .95, volume: volume * .55, attack: .03 });
}
// Holz splittert: ein dumpfer Einschlag und ein paar kurze Knackser
function woodHit(start, volume) {
  const v = roughly(.12);
  tone(soundBus, start, { freq: 165 * v, to: 85 * v, length: .2, volume: volume * .7, attack: .004 });
  for (let n = 0; n < 4; n++)
    noise(start + (n && randBetween(.02, .2)), { freq: randBetween(500, 1500), length: randBetween(.04, .09), volume: volume * (n ? .5 : .9), attack: .003, type: 'bandpass', q: 1.6 });
}
function splashSound(start, volume, length = .55) {
  noise(start, { freq: 1500 * roughly(.15), to: 380, length, volume, attack: .03 });
  noise(start + .05, { freq: 2400, to: 1300, length: length * .7, volume: volume * .3, attack: .06, type: 'bandpass' });
}
// Klingen: hohe, unreine Teiltöne, kurz und gedämpft
function bladeSound(start, volume) {
  const v = roughly(.13);
  for (const [freq, loud, length] of [[1040, 1, .3], [1520, .6, .22], [2290, .35, .15], [3080, .12, .09]])
    tone(soundBus, start, { freq: freq * v, length: length * roughly(.2), volume: volume * loud, type: 'sine', attack: .003 });
  noise(start, { freq: 3000 * v, length: .045, volume: volume * .8, attack: .003, type: 'bandpass' });
}
// Rufende Menge: tiefe Stimmen durch einen Filter, der wie ein offener Mund klingt
function shoutSound(start, volume, length = .38) {
  const mouth = filterTo('bandpass', 640, 1.4);
  for (let n = 0; n < 5; n++) {
    const freq = randBetween(115, 205), at = start + randBetween(0, .09);
    tone(mouth, at, { freq: freq * 1.12, to: freq * .86, length: length * roughly(.2), volume: volume * .4, type: 'sawtooth', attack: .06 });
  }
  noise(start, { freq: 820, length, volume: volume * .5, attack: .07, type: 'bandpass', q: 1.2 });
}
// Holz knarzt: ein ganz tiefer, ruckelnder Ton durch einen Holzkörper
function creakSound(start, length, volume, pitch = 1) {
  const freq = randBetween(34, 46) * pitch, body = filterTo('bandpass', randBetween(420, 620) * pitch, 4);
  tone(body, start, { freq, to: freq * randBetween(1.3, 1.7), length: length * .55, volume, type: 'sawtooth', attack: length * .2 });
  tone(body, start + length * .45, { freq: freq * 1.5, to: freq * .8, length: length * .55, volume: volume * .8, type: 'sawtooth', attack: length * .1 });
}

// Gegner in Sicht: warme, gedämpfte Bläser. Jeder Lauf ist ein gebrochener Mollakkord, der nächste liegt höher,
// am Ende steht ein kräftiger Schlussakkord mit Pauke.
function brass(t, notes, length, volume) {
  const filter = filterTo('lowpass', 1500, 1);
  filter.frequency.setValueAtTime(1500, t);
  filter.frequency.exponentialRampToValueAtTime(420, t + length);
  for (const note of notes) {
    tone(filter, t, { freq: noteFreq(note) * 1.003, length, volume: volume * .6, type: 'sawtooth', attack: .02 });
    tone(filter, t, { freq: noteFreq(note) * .997, length, volume: volume * .6, type: 'sawtooth', attack: .026 });
    tone(soundBus, t, { freq: noteFreq(note), length, volume: volume * .7, attack: .018 });
  }
}
function encounterSound(t, runs, step) {
  runs.forEach((root, r) => {
    const start = t + r * step * 4;
    thump(start, .12);
    [0, 3, 7, 12].forEach((note, n) => brass(start + n * step, [root + note], step * 1.7, .036));
  });
  const end = t + runs.length * step * 4, root = runs[runs.length - 1];
  thump(end, .2);
  thump(end + step * 1.5, .12);
  brass(end, [root - 12, root - 5, root, root + 3], .95, .03);
}

const SOUNDS = {
  click(t) {
    const v = roughly(.05);
    tone(soundBus, t, { freq: 620 * v, to: 420 * v, length: .06, volume: .06, type: 'sine', attack: .004 });
    noise(t, { freq: 1300 * v, length: .025, volume: .018, attack: .003, type: 'bandpass' });
  },
  // Anlegen: eine Welle läuft aus, das Schiff stößt weich an, dazu zwei Saiten
  land(t) {
    noise(t, { freq: 620 * roughly(), to: 240, length: .6, volume: .07, attack: .08 });
    thump(t + .02, .07);
    const shift = musicShift(), [low, high] = pick([[67, 72], [64, 67], [67, 76], [72, 76]]);
    pluckString(soundBus, t + .07, low + shift, .5, .1);
    pluckString(soundBus, t + .19, high + shift, .8, .1);
  },
  // Vorsicht: zwei tiefe, warme Hörner und eine leise Pauke
  danger(t) {
    thump(t, .09);
    brass(t, [50, 57], .34, .026);
    thump(t + .24, .11);
    brass(t + .24, [46, 53, 58], .75, .024);
  },
  encounter: t => encounterSound(t, [50], .075),               // selbst in Gegner hineingefahren: kurz
  hunt: t => encounterSound(t, [50, 53, 57], .062),            // die Marine greift an: steigert sich über drei Läufe
  coin(t) {
    const shift = musicShift(), notes = pick([[84, 88], [83, 88], [79, 84], [84, 91]]);
    notes.forEach((note, n) => bellTone(t + n * .065, note + shift, .26 + n * .1, .042));
    if (Math.random() < .6) bellTone(t + .15, notes[1] + shift, .18, .012);
  },
  // Schneller Kampf: Trommeln, danach passen die Kanonen zu den Schüssen auf dem Bild
  battle(t) {
    [0, .18, .36, .45, .54].forEach((at, n) => thump(t + at, .13 + n * .012));
    if (calmMotion.matches) return cannonSound(t + .3, .16);
    for (const { at, ours, miss } of SCENE_SHOTS) {
      const shot = t + at * BATTLE_MS / 1000, hit = shot + SHOT_FLIGHT * BATTLE_MS / 1000;
      cannonSound(shot, ours ? .17 : .12);
      if (miss) splashSound(hit, .05); else woodHit(hit, ours ? .07 : .1);
    }
  },
  // Schiffe und Inseln: Pauke, ein schnell gestrichener Akkord, Hörner darunter und oben ein paar Glocken
  win(t) {
    const shift = musicShift(), chord = pick([[60, 67, 72, 76, 79], [60, 64, 72, 76, 84], [55, 64, 67, 76, 79]]);
    thump(t, .12);
    thump(t + .3, .1);
    [53, 57, 60].forEach(note => pluckString(soundBus, t, note + shift, .22, .07));
    chord.forEach((note, n) => { pluckString(soundBus, t + .3 + n * .04, note + shift, 1.1, .1); pluck(t + .3 + n * .04, note + shift, 1.2, .024); });
    brass(t + .3, [48, 55, 60, 64].map(note => note + shift), 1.05, .022);
    [79, 84, 88].forEach((note, n) => bellTone(t + .48 + n * .09, note + shift, .7, .014));
  },
  // Verloren: weich nach unten, ohne Drama
  lose(t) {
    const shift = musicShift();
    thump(t, .11);
    [[0, 57], [.2, 53], [.42, 50]].forEach(([at, note]) => { pluckString(soundBus, t + .03 + at, note + shift, .7, .1); pluck(t + .03 + at, note + shift, .8, .035); });
    heldTone(soundBus, t + .42, { note: 38 + shift, length: .7, volume: .035, type: 'horn', attack: .08, release: .4, cutoff: 520 });
    noise(t + .3, { freq: 380, to: 160, length: 1, volume: .04, attack: .25 });
  },
  // Einzelne Leute auf Inseln kämpft man ständig, deshalb nur ganz kurz und leise
  winSmall(t) {
    const [low, high] = pick([[67, 72], [67, 76], [64, 72], [72, 79]]), shift = musicShift();
    pluckString(soundBus, t, low + shift, .12, .045);
    pluckString(soundBus, t + .065, high + shift, .22, .045);
    pluck(t + .065, high + shift, .3, .016);
  },
  loseSmall(t) {
    thump(t, .045);
    pluckString(soundBus, t + .02, pick([53, 55, 57]) + musicShift(), .2, .05);
  },
  magic(t) {
    const shift = musicShift(), notes = pick([[72, 76, 79, 83, 86, 91], [71, 74, 79, 83, 86, 88], [72, 74, 79, 84, 86, 91]]);
    notes.forEach((note, n) => bellTone(t + n * .075, note + shift, .75, .024));
    heldTone(soundBus, t + .1, { note: 60 + shift, length: .6, volume: .018, type: 'triangle', attack: .3, release: .5, detune: [-8, 8] });
    noise(t, { freq: 900, to: 2600, length: .8, volume: .012, attack: .4, type: 'bandpass' });
  },
  // Der Ausguck pfeift: zwei weiche Flötentöne
  spot(t) {
    const shift = musicShift(), high = pick([79, 81, 84]);
    heldTone(soundBus, t, { note: 76 + shift, length: .09, volume: .036, type: 'flute', attack: .02, release: .1 });
    heldTone(soundBus, t + .13, { note: high + shift, length: .3, volume: .04, type: 'flute', attack: .03, release: .2, vibrato: 14 });
  },

  // Runde für Runde
  cannons(t) {
    for (let n = 0; n < 4; n++) cannonSound(t + n * .09 + randBetween(0, .025), .19 - n * .015);
  },
  board(t) {
    shoutSound(t, .16);
    for (let n = 0; n < 4; n++) bladeSound(t + .14 + n * .115 + randBetween(0, .04), randBetween(.016, .026));
    thump(t + .12, .1);
    thump(t + .36, .08);
  },
  // Deckung: Luken klappen zu
  cover(t) {
    noise(t, { freq: 500, to: 1100, length: .16, volume: .04, attack: .08, type: 'bandpass' });
    for (const [at, loud] of [[.08, .1], [.17, .07], [.28, .09]]) {
      const v = roughly(.1);
      tone(soundBus, t + at, { freq: 215 * v, to: 125 * v, length: .13, volume: loud, attack: .004 });
      noise(t + at, { freq: 850 * v, length: .05, volume: loud * .8, attack: .003, type: 'bandpass', q: 1.5 });
    }
  },
  hit(t) { woodHit(t, .22); woodHit(t + randBetween(.09, .14), .12); },
  // Der große Schlag starker Captains
  crush(t) {
    cannonSound(t, .26);
    woodHit(t + .03, .16);
    brass(t, [38, 45], .6, .035);
    splashSound(t + .12, .07, .8);
  },
  special(t) {
    const v = roughly(.03);
    tone(soundBus, t, { freq: 150 * v, to: 520 * v, length: .3, volume: .06, attack: .15 });
    noise(t, { freq: 350, to: 2200, length: .3, volume: .05, attack: .2, type: 'bandpass' });
    cannonSound(t + .24, .2);
    [62, 69, 74].forEach((note, n) => bellTone(t + .25 + n * .03, note, .8, .03));
  },
  heal(t) {
    const shift = musicShift();
    [67, 72, 76, 79].forEach((note, n) => pluck(t + n * .08, note + shift, .7, .035));
    heldTone(soundBus, t, { note: 60 + shift, length: .5, volume: .022, type: 'flute', attack: .15, release: .4 });
  },

  // Besondere Züge, je Schlüssel aus SPECIALS. Was hier fehlt, klingt wie special.
  conqueror(t) {                       // ein tiefer Druck, der über das Wasser rollt
    tone(soundBus, t, { freq: 78, to: 34, length: 1.1, volume: .16, type: 'sine', attack: .05 });
    noise(t, { freq: 160, to: 420, length: .9, volume: .08, attack: .25 });
    brass(t + .05, [38, 45, 50], .9, .022);
    for (const at of [.12, .34]) noise(t + at, { freq: 1500, to: 500, length: .12, volume: .03, attack: .01, type: 'bandpass', q: 2 });
  },
  armament(t) {                        // Faust holt aus und trifft wie Eisen
    noise(t, { freq: 300, to: 900, length: .3, volume: .05, attack: .22, type: 'bandpass' });
    thump(t + .34, .15);
    tone(soundBus, t + .34, { freq: 196, to: 150, length: .4, volume: .06, type: 'sine', attack: .004 });
    bellTone(t + .345, 57, .5, .03);
  },
  logia(t) {                           // Rauschen, das aufsteigt und hinüberweht
    noise(t, { freq: 340, to: 1500, length: .55, volume: .09, attack: .3, type: 'bandpass' });
    noise(t + .45, { freq: 1100, to: 220, length: .7, volume: .1, attack: .05 });
    [62, 69].forEach((note, n) => heldTone(soundBus, t + n * .06, { note, length: .5, volume: .016, type: 'flute', attack: .2, release: .4, slide: -200 }));
  },
  zoan(t) {                            // Knurren, Galopp, Krallen
    const throat = filterTo('lowpass', 520, 1.4), v = roughly(.08);
    tone(throat, t, { freq: 92 * v, to: 66 * v, length: .5, volume: .12, type: 'sawtooth', attack: .1 });
    for (const at of [.1, .2, .3]) thump(t + at, .09);
    for (const at of [.4, .46, .52]) noise(t + at, { freq: 1900, to: 900, length: .1, volume: .045, attack: .01, type: 'bandpass', q: 1.4 });
  },
  paramecia(t) {                       // verdrehte Spieluhr
    [74, 80, 73, 79].forEach((note, n) => bellTone(t + n * .1, note, .5, .022));
    heldTone(soundBus, t, { note: 62, length: .7, volume: .025, type: 'sine', attack: .1, release: .3, vibrato: 60, slide: 300 });
  },
  weapon(t) {                          // gezogene Klinge, dann ein langer Schnitt
    bladeSound(t, .024);
    noise(t + .16, { freq: 700, to: 2300, length: .28, volume: .06, attack: .16, type: 'bandpass', q: 1.2 });
    thump(t + .46, .16);
    bellTone(t + .46, 81, .9, .02);
  },
  shipwright(t) {                      // vier Hammerschläge auf Eisen
    for (const at of [0, .13, .26, .42]) { tone(soundBus, t + at, { freq: 190 * roughly(.05), to: 130, length: .12, volume: .09, attack: .004 }); bellTone(t + at, 64, .16, .02); }
  },
  archaeologist(t) {                   // drei leise Töne suchen, einer findet
    const shift = musicShift();
    [69, 72, 76].forEach((note, n) => pluck(t + n * .1, note + shift, .2, .028));
    bellTone(t + .34, 84 + shift, .7, .032);
  },
  // Ein starker Gegner holt zum großen Schlag aus
  gather(t) {
    tone(soundBus, t, { freq: 58, to: 104, length: 1, volume: .08, type: 'sine', attack: .6 });
    noise(t, { freq: 180, to: 700, length: .95, volume: .035, attack: .7, type: 'bandpass' });
  },

  // Neue Räume, Kaiser und Erben: alle kurz und leise
  threat(t) {                          // Eigenheit eines Gegners: zwei tiefe Saiten und ein ferner Gong
    pluckString(soundBus, t, 45, .4, .08);
    pluckString(soundBus, t + .16, 46, .7, .08);
    bellTone(t + .16, 58, 1, .018);
  },
  picker(t) {                          // Karten werden aufgefächert
    for (let n = 0; n < 3; n++) noise(t + n * .07, { freq: 1300 + n * 160, to: 800, length: .08, volume: .035, attack: .02, type: 'bandpass' });
    pluck(t + .2, 67 + musicShift(), .3, .02);
  },
  pick: t => pluck(t, pick([72, 74, 76]) + musicShift(), .18, .022),
  build(t) {                           // Säge, zwei Hammerschläge, fertig
    for (const at of [0, .16]) noise(t + at, { freq: 900, to: 1300, length: .13, volume: .03, attack: .05, type: 'bandpass', q: 2 });
    for (const at of [.36, .52]) { tone(soundBus, t + at, { freq: 210 * roughly(.05), to: 120, length: .12, volume: .09, attack: .004 }); noise(t + at, { freq: 900, length: .05, volume: .05, attack: .003, type: 'bandpass' }); }
    const shift = musicShift();
    [60, 64, 67].forEach((note, n) => pluckString(soundBus, t + .7 + n * .05, note + shift, .7, .06));
  },
  trained(t) {                         // Gong im Dojo, danach steigt eine Flöte auf
    const shift = musicShift();
    thump(t, .08);
    bellTone(t, 50 + shift, 1.5, .05);
    [67, 69, 72, 76].forEach((note, n) => heldTone(soundBus, t + .2 + n * .12, { note: note + shift, length: n === 3 ? .45 : .1, volume: .032, type: 'flute', attack: .03, release: .2, vibrato: n === 3 ? 14 : 0 }));
  },
  rescue(t) {                          // ruhiger Herzschlag, dann Wärme
    const shift = musicShift();
    for (const at of [0, .22, .8, 1.02]) tone(soundBus, t + at, { freq: 74, to: 52, length: .16, volume: at % .8 ? .07 : .1, type: 'sine', attack: .015 });
    [60, 64, 67, 72].forEach((note, n) => pluck(t + .5 + n * .13, note + shift, .9, .026));
  },
  emperorFall(t) {                     // eine Krone fällt, tiefe Hörner, ein letzter Glockenschlag
    [88, 86, 87].forEach((note, n) => bellTone(t + [0, .17, .27][n], note, .3, .02 - n * .004));
    thump(t + .5, .14);
    brass(t + .5, [41, 48, 53], .7, .022);
    brass(t + 1.05, [36, 43, 48, 52], 1.3, .022);
    thump(t + 1.05, .12);
    bellTone(t + 1.1, 60, 1.8, .035);
  },
  heir(t) {                            // Segel füllt sich, eine Melodie über Horn und Saiten
    const shift = musicShift();
    noise(t, { freq: 260, to: 700, length: .8, volume: .045, attack: .45, type: 'bandpass' });
    creakSound(t + .1, .5, .05, 1.1);
    [[.3, 60], [.5, 64], [.7, 67], [1, 72]].forEach(([at, note], n) => { pluckString(soundBus, t + at, note + shift, .8, .075); heldTone(soundBus, t + at, { note: note - 12 + shift, length: n === 3 ? .8 : .16, volume: .025, type: 'horn', attack: .05, release: .3, cutoff: 900 }); });
  },
  outpost(t) {                         // Flagge knattert am Mast hoch, kurzer Trommelwirbel
    const shift = musicShift();
    for (let n = 0; n < 4; n++) noise(t + n * .07, { freq: 620 + n * 90, length: .06, volume: .035, attack: .015, type: 'bandpass' });
    for (const [at, loud] of [[.05, .05], [.13, .06], [.21, .07], [.34, .1]]) thump(t + at, loud);
    [55, 62, 67].forEach((note, n) => pluckString(soundBus, t + .34 + n * .04, note + shift, .7, .06));
  },

  // Schatztruhe: Schloss, knarrender Deckel, dann klimpert das Gold
  chest(t) {
    for (const at of [0, .09]) { tone(soundBus, t + at, { freq: 760 * roughly(), to: 420, length: .06, volume: .05, attack: .003 }); noise(t + at, { freq: 1700, length: .04, volume: .05, attack: .003, type: 'bandpass' }); }
    creakSound(t + .16, .5, .1, 1.35);
    const shift = musicShift(), notes = [72, 76, 79, 84, 88];
    for (let n = 0; n < 11; n++) bellTone(t + .6 + n * .05 + randBetween(0, .03), pick(notes) + 12 * (n % 3 === 0) + shift, .3, randBetween(.009, .018));
    thump(t + .62, .1);
    [48, 55, 60, 64, 67, 72].forEach((note, n) => pluckString(soundBus, t + .62 + n * .045, note + shift, 1.3, .09));
    brass(t + .66, [48, 55, 64].map(note => note + shift), 1.2, .02);
  },
  wreck(t) {
    creakSound(t, .8, .3, .85);
    creakSound(t + .75, .55, .22, 1.15);
    noise(t, { freq: 300, to: 520, length: 1.4, volume: .035, attack: .5 });
  },
  // Einen Raum tiefer: ein Knarzen, dann klirrt der Fund
  wreckStep(t) {
    creakSound(t, .4, .2, randBetween(.9, 1.2));
    bellTone(t + .3, 79 + musicShift(), .3, .034);
    bellTone(t + .37, 84 + musicShift(), .35, .034);
  },
  wreckBreak(t) {
    creakSound(t, .35, .13, 1.2);
    for (let n = 0; n < 5; n++) woodHit(t + .22 + n * randBetween(.07, .11), .13 - n * .015);
    tone(soundBus, t + .24, { freq: 90, to: 36, length: .8, volume: .15, type: 'sine', attack: .01 });
    splashSound(t + .45, .1, 1.1);
  },
  // Geisterschiff: ein hohler, schwankender Gesang und eine Spieluhr weit weg
  ghost(t) {
    [[0, 69, .7], [.62, 72, .5], [1.05, 68, .9]].forEach(([at, note, length]) =>
      heldTone(soundBus, t + at, { note, length, volume: .03, type: 'sine', attack: .2, release: .5, vibrato: 35, slide: -140, detune: [0, 9] }));
    noise(t, { freq: 420, to: 760, length: 2, volume: .04, attack: .8, type: 'bandpass', q: 3 });
    [81, 76, 80].forEach((note, n) => bellTone(t + .5 + n * .33, note, .6, .009));
    creakSound(t + .3, .7, .05, .8);
  },
  card(t) {
    noise(t, { freq: 1500, to: 900, length: .09, volume: .06, attack: .02, type: 'bandpass' });
    bellTone(t + .08, pick([76, 79, 81]), .4, .034);
  },
  // Seekönig: Wasser steigt, dann ein tiefes Grollen
  seaKing(t) {
    const throat = filterTo('lowpass', 360, 1.5), v = roughly(.08);
    splashSound(t, .08, 1);
    tone(throat, t + .2, { freq: 62 * v, to: 41 * v, length: 1.5, volume: .15, type: 'sawtooth', attack: .3 });
    tone(throat, t + .2, { freq: 65.5 * v, to: 43.5 * v, length: 1.4, volume: .12, type: 'sawtooth', attack: .35 });
    noise(t + .2, { freq: 210, to: 110, length: 1.6, volume: .16, attack: .4 });
    thump(t + .1, .13);
  },
  whirlpool(t) {
    noise(t, { freq: 300, to: 1300, length: .9, volume: .09, attack: .5, type: 'bandpass', q: 1.5 });
    noise(t + .7, { freq: 1300, to: 250, length: 1, volume: .09, attack: .2 });
    tone(soundBus, t, { freq: 90, to: 210, length: 1, volume: .06, type: 'sine', attack: .5 });
    splashSound(t + 1.1, .08, .8);
  },
};
function playSound(name, delay = 0) {
  if (audio && audio.state === 'running' && audioOn.sound) SOUNDS[name](audio.currentTime + delay);
}
// Eine Runde im Kampf: erst der eigene Zug, kurz danach der des Gegners und der Treffer (Ergebnis von playRound)
function playRoundSound({ move, plan, charging, taken }) {
  const special = SPECIALS[move];
  playSound(!special ? move : move !== 'shipwright' && special.heal ? 'heal' : Object.hasOwn(SOUNDS, move) ? move : 'special');
  if (charging) return taken ? playSound('crush', .3) : undefined;
  if (plan !== move && !special) playSound(plan, .16);
  if (taken) playSound('hit', .36);
}

// ---------- Segeln: leises, gleichmäßiges Rauschen am Rumpf, das beim Losfahren an- und beim Anhalten abschwillt ----------
const SAIL_VOLUME = .075;
let sailing = null;                  // { gain, splashAt, creakAt }, entsteht bei der ersten Fahrt
// 6 Sekunden dumpfes Rauschen; das Ende wird in den Anfang geblendet, damit man die Schleife nicht hört
function waterLoop() {
  const rate = audio.sampleRate, length = rate * 6, fade = rate;
  const buffer = audio.createBuffer(1, length, rate), data = buffer.getChannelData(0), raw = new Float32Array(length + fade);
  let last = 0, peak = 0;
  for (let n = 0; n < raw.length; n++) raw[n] = last = last * .985 + (Math.random() * 2 - 1) * .12;
  for (let n = 0; n < length; n++) {
    const mix = n < fade ? n / fade : 1;
    data[n] = raw[n] * Math.sqrt(mix) + (n < fade ? raw[length + n] * Math.sqrt(1 - mix) : 0);
    peak = Math.max(peak, Math.abs(data[n]));
  }
  for (let n = 0; n < length; n++) data[n] /= peak;
  return buffer;
}
// Endloses Rauschen, dessen Filter langsam schwankt. Gibt den Regler für die Lautstärke zurück, am Anfang still.
function endlessNoise(buffer, { type, freq, sway, speed, q = .7 }) {
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  const swell = audio.createOscillator(), depth = audio.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  swell.frequency.value = speed;
  depth.gain.value = sway;
  gain.gain.value = 0;
  swell.connect(depth).connect(filter.frequency);
  source.connect(filter).connect(gain).connect(soundBus);
  source.start();
  swell.start();
  return gain;
}
function startSailing() {
  // langsame Dünung: das Wasser rauscht mal heller, mal dunkler
  const gain = endlessNoise(waterLoop(), { type: 'lowpass', freq: 520, sway: 190, speed: .22 });
  sailing = { gain, splashAt: audio.currentTime + 1, creakAt: audio.currentTime + 4 };
}
// Wird bei jedem Schritt aufgerufen und hält das Rauschen am Leben; ohne neuen Schritt klingt es von selbst aus
function playWater() {
  if (!audio || audio.state !== 'running' || !audioOn.sound) return;
  if (!sailing) startSailing();
  const now = audio.currentTime, { gain } = sailing.gain;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(SAIL_VOLUME, now, .25);
  gain.setTargetAtTime(0, now + .22, .3);
  if (now > sailing.splashAt) {        // Welle am Bug
    noise(now, { freq: 700 + Math.random() * 300, length: .7, volume: .03, attack: .2 });
    sailing.splashAt = now + 1.4 + Math.random() * 2;
  }
  if (now > sailing.creakAt) {         // Holz knarzt
    creakSound(now, randBetween(.4, .7), .02);
    sailing.creakAt = now + 7 + Math.random() * 9;
  }
}

// ---------- Umgebung: Wind auf offener See, Möwen bei Inseln, Grollen in der New World, Blasen in der Tiefe ----------
// Lautstärken je Stimmung der Musik (siehe placeMood); was fehlt, ist still
const SEA_AIR = {
  north: { wind: .02 }, east: { wind: .013 }, west: { wind: .013 }, south: { wind: .011 },
  grand: { wind: .018 }, newWorld: { wind: .02, rumble: .1 }, deep: { rumble: .05 },
};
const GULL_DISTANCE = 6;             // in Tiles
let seaAir = null;                  // { wind, rumble, gullAt, eventAt }, entsteht beim ersten Segeln
function gullCries(t) {
  const far = randBetween(.5, 1), out = filterTo('lowpass', 2300, .5), high = randBetween(1000, 1250);
  for (let n = 0, at = t, count = randInt(2, 4); n < count; n++, at += randBetween(.24, .4)) {
    const freq = high * roughly(.04) * (1 - n * .04);
    tone(out, at, { freq: freq * .8, to: freq * 1.15, length: .1, volume: .009 * far, attack: .04 });
    tone(out, at + .07, { freq: freq * 1.15, to: freq * .7, length: .26, volume: .012 * far, attack: .03 });
  }
}
function bubbleSound(t) {
  for (let n = 0, at = t, count = randInt(3, 7); n < count; n++, at += randBetween(.07, .22)) {
    const freq = randBetween(260, 520);
    tone(soundBus, at, { freq, to: freq * 1.8, length: .09, volume: .014, type: 'sine', attack: .02 });
  }
}
function playSeaAir() {
  if (!audio || audio.state !== 'running' || !audioOn.sound) return;
  const mood = placeMood(), { wind = 0, rumble = 0 } = SEA_AIR[mood] || {}, now = audio.currentTime;
  if (!seaAir) {
    if (mood === 'menu') return;
    const buffer = waterLoop();
    seaAir = {
      wind: endlessNoise(noiseBuffer, { type: 'bandpass', freq: 460, sway: 170, speed: .09, q: 1.1 }),
      rumble: endlessNoise(buffer, { type: 'lowpass', freq: 120, sway: 40, speed: .06 }), gullAt: now + 5, eventAt: now + 12,
    };
  }
  const near = mood !== 'menu' && mood !== 'deep' && game.islands.some(i => Math.hypot(i.x - game.ship.x, i.y - game.ship.y) < GULL_DISTANCE);
  seaAir.wind.gain.setTargetAtTime(near ? wind * .5 : wind, now, 1.5);
  seaAir.rumble.gain.setTargetAtTime(rumble, now, 1.5);
  if (now > seaAir.gullAt && near && mood !== 'newWorld') {
    if (!document.hidden) gullCries(now);
    seaAir.gullAt = now + randBetween(9, 24);
  }
  if (now > seaAir.eventAt) {
    if (mood === 'deep') bubbleSound(now);
    if (mood === 'newWorld') noise(now, { freq: 95, to: 60, length: 3.5, volume: .14, attack: 1 });      // ferner Donner
    seaAir.eventAt = now + randBetween(...(mood === 'deep' ? [4, 11] : [18, 45]));
  }
}

// ---------- Schalter und Klicks ----------
// Zweimal vorhanden: groß bei den Speicherständen, klein im Spiel
const audioButtons = document.querySelectorAll('[data-audio]');
const AUDIO_NAMES = { sound: 'Sound', music: 'Music' };
function renderAudioButtons() {
  for (const b of audioButtons) {
    const { audio: kind } = b.dataset;
    b.textContent = `${AUDIO_NAMES[kind]}: ${audioOn[kind] ? 'on' : 'off'}`;
    b.classList.toggle('off', !audioOn[kind]);
  }
}
function toggleAudio(kind) {
  audioOn[kind] = !audioOn[kind];
  try { localStorage.setItem(AUDIO_KEY, JSON.stringify(audioOn)); } catch { /* gilt dann nur bis zum Neuladen */ }
  const bus = kind === 'sound' ? soundBus : musicBus;
  if (bus) bus.gain.setTargetAtTime(audioOn[kind] ? 1 : 0, audio.currentTime, .05);
  renderAudioButtons();
}
for (const b of audioButtons) b.onclick = () => { toggleAudio(b.dataset.audio); b.blur(); };
renderAudioButtons();
document.addEventListener('click', e => { if (e.target.closest('button, summary')) playSound('click'); }, true);
