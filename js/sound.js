// ---------- Sounds und Musik: alles im Browser erzeugt, keine Audiodateien ----------
const AUDIO_KEY = 'stefs-adventure-audio';       // gilt für alle Spielstände, deshalb nicht in game
const audioOn = { sound: true, music: true };
try { Object.assign(audioOn, JSON.parse(localStorage.getItem(AUDIO_KEY))); } catch { /* Standard behalten */ }

let audio = null, soundBus = null, musicBus = null, noiseBuffer = null;

function connectAudio(context) {
  audio = context;
  soundBus = audio.createGain();
  musicBus = audio.createGain();
  soundBus.gain.value = audioOn.sound ? 1 : 0;
  musicBus.gain.value = audioOn.music ? 1 : 0;
  soundBus.connect(audio.destination);
  musicBus.connect(audio.destination);
  noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let n = 0; n < data.length; n++) data[n] = Math.random() * 2 - 1;
}

// Browser erlauben Ton erst nach der ersten Eingabe
function wakeAudio() {
  if (!audio && window.AudioContext) {
    connectAudio(new AudioContext());
    nextBar = audio.currentTime + .5;
    setInterval(scheduleMusic, 250);
  }
  if (audio && audio.state === 'suspended' && !document.hidden) audio.resume();
}
for (const type of ['pointerdown', 'keydown']) addEventListener(type, wakeAudio, true);
document.addEventListener('visibilitychange', () => {
  if (audio) document.hidden ? audio.suspend() : audio.resume();
});

// Ein Ton: weich ein- und ausgeblendet, bei to gleitet die Höhe dorthin
function tone(bus, start, { freq, to, length, volume, type = 'triangle', attack = .008 }) {
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(gain).connect(bus);
  osc.start(start);
  osc.stop(start + length + .02);
}
// Rauschen durch einen Filter: Wasser oder Trommel
function noise(start, { freq, length, volume, attack = .01 }) {
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = noiseBuffer;
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, start + length);
  source.connect(filter).connect(gain).connect(soundBus);
  source.start(start, Math.random() * .4, length + .02);
}

const noteFreq = note => 440 * 2 ** ((note - 69) / 12);      // MIDI-Note, 69 = A4
function melody(start, notes, step, options) {
  notes.forEach((note, n) => tone(soundBus, start + n * step, { freq: noteFreq(note), ...options }));
}

// Weicher gezupfter Ton: Grundton und leise Oktave, klingt sanft aus
function pluck(start, note, length, volume) {
  tone(soundBus, start, { freq: noteFreq(note), length, volume, type: 'sine', attack: .012 });
  tone(soundBus, start, { freq: noteFreq(note + 12), length: length * .5, volume: volume * .25, type: 'sine', attack: .012 });
}
const thump = (start, volume) => tone(soundBus, start, { freq: 105, to: 60, length: .22, volume, type: 'sine', attack: .01 });

// Gegner in Sicht: warme, gedämpfte Bläser. Jeder Lauf ist ein gebrochener Mollakkord, der nächste liegt höher,
// am Ende steht ein kräftiger Schlussakkord mit Pauke.
function brass(t, notes, length, volume) {
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1500, t);
  filter.frequency.exponentialRampToValueAtTime(420, t + length);
  filter.connect(soundBus);
  for (const note of notes) {
    tone(filter, t, { freq: noteFreq(note), length, volume, type: 'sawtooth', attack: .018 });
    tone(soundBus, t, { freq: noteFreq(note), length, volume: volume * .7, attack: .018 });
  }
}
function encounterSound(t, runs, step) {
  runs.forEach((root, r) => {
    const start = t + r * step * 4;
    thump(start, .12);
    [0, 3, 7, 12].forEach((note, n) => brass(start + n * step, [root + note], step * 1.7, .04));
  });
  const end = t + runs.length * step * 4, root = runs[runs.length - 1];
  thump(end, .2);
  thump(end + step * 1.5, .12);
  brass(end, [root - 12, root - 5, root, root + 3], .95, .034);
}

const SOUNDS = {
  click: t => tone(soundBus, t, { freq: 620, to: 430, length: .06, volume: .05, type: 'sine' }),
  land(t) {
    noise(t, { freq: 260, length: .18, volume: .16 });
    melody(t + .05, [67, 72], .11, { length: .4, volume: .08 });
  },
  danger: t => melody(t, [50, 51], .16, { length: .45, volume: .11 }),
  encounter: t => encounterSound(t, [50], .075),               // selbst in Gegner hineingefahren: kurz
  hunt: t => encounterSound(t, [50, 53, 57], .062),            // die Marine greift an: steigert sich über drei Läufe
  coin: t => melody(t, [83, 88], .07, { length: .22, volume: .05, type: 'sine' }),
  battle(t) {
    for (const beat of [0, .18, .36, .45, .54]) {
      tone(soundBus, t + beat, { freq: 130, to: 55, length: .2, volume: .2, type: 'sine' });
      noise(t + beat, { freq: 900, length: .08, volume: .06 });
    }
  },
  // Schiffe und Inseln: ein warmer, schnell gestrichener Akkord, jedes Mal in einer anderen Tonart
  win(t) {
    const shift = pick([-5, 0, 2]);
    thump(t, .1);
    [60, 67, 72, 76, 79].forEach((note, n) => pluck(t + n * .045, note + shift, 1.1, .045));
  },
  lose(t) {
    thump(t, .1);
    pluck(t + .04, 57, .6, .06);
    pluck(t + .26, 53, .9, .06);
  },
  // Einzelne Leute auf Inseln kämpft man ständig, deshalb nur ganz kurz und leise
  winSmall(t) {
    const note = pick([67, 69, 72]);
    pluck(t, note, .25, .035);
    pluck(t + .07, note + 7, .4, .035);
  },
  loseSmall(t) {
    thump(t, .06);
    pluck(t + .02, 55, .35, .035);
  },
  magic: t => melody(t, [72, 76, 79, 83, 86, 91], .08, { length: .5, volume: .05, type: 'sine' }),
};
function playSound(name) {
  if (audio && audio.state === 'running' && audioOn.sound) SOUNDS[name](audio.currentTime);
}

// ---------- Segeln: leises, gleichmäßiges Rauschen am Rumpf, das beim Losfahren an- und beim Anhalten abschwillt ----------
const SAIL_VOLUME = .075;
let sailing = null;                  // { gain, splashAt, creakAt }, entsteht bei der ersten Fahrt
function startSailing() {
  // 6 Sekunden dumpfes Rauschen; das Ende wird in den Anfang geblendet, damit man die Schleife nicht hört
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

  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  const swell = audio.createOscillator(), depth = audio.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  swell.frequency.value = .22;         // langsame Dünung: das Wasser rauscht mal heller, mal dunkler
  depth.gain.value = 190;
  gain.gain.value = 0;
  swell.connect(depth).connect(filter.frequency);
  source.connect(filter).connect(gain).connect(soundBus);
  source.start();
  swell.start();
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
    const freq = 150 + Math.random() * 40;
    tone(soundBus, now, { freq, to: freq * .8, length: .35, volume: .012, attack: .09 });
    sailing.creakAt = now + 6 + Math.random() * 7;
  }
}

// ---------- Hintergrundmusik: ruhige Akkorde, darüber zufällige Töne, wiederholt sich dadurch nie genau ----------
const BAR = 3.2;                     // Sekunden pro Takt
const CHORDS = [[48, 55, 64], [43, 50, 59], [45, 52, 60], [41, 48, 57]];      // C, G, Am, F
const MUSIC_NOTES = [67, 69, 72, 74, 76, 79];      // Pentatonik, passt zu allen vier Akkorden
let nextBar = 0, barCount = 0, lastNote = 2;
function playBar(t) {
  const chord = CHORDS[barCount++ % CHORDS.length];
  chord.forEach((note, n) => tone(musicBus, t + n * BAR / 8, { freq: noteFreq(note), length: BAR * 1.1, volume: .022, attack: .15 }));
  for (let eighth = 0; eighth < 8; eighth += 2) {
    if (Math.random() < .4) continue;
    lastNote = Math.max(0, Math.min(MUSIC_NOTES.length - 1, lastNote + randInt(-2, 2)));
    tone(musicBus, t + eighth * BAR / 8, { freq: noteFreq(MUSIC_NOTES[lastNote]), length: 1.3, volume: .018, type: 'sine', attack: .04 });
  }
}
function scheduleMusic() {
  if (audio.state !== 'running') return;
  if (nextBar < audio.currentTime) nextBar = audio.currentTime + .1;
  while (nextBar < audio.currentTime + 1) { playBar(nextBar); nextBar += BAR; }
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
