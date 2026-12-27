// ---------- Musik: jede Gegend hat ihr eigenes Stück ----------
// Die Melodien (Teil A und B) sind selbst geschrieben. Bei jedem Durchgang werden sie neu verziert, anders besetzt und
// mit frei erfundenen Zwischenspielen und Pausen gemischt, deshalb klingt es nie genau gleich.
// Schreibweise: Stufe der Tonleiter:Länge in Achteln, - ist eine Pause, | trennt Takte. 0 ist der Grundton, 7 die Oktave.
const MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];
const MINOR = [0, 2, 3, 5, 7, 8, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11];

// root: Grundton der Melodie · steps: Achtel pro Takt · eighth: Dauer einer Achtel · leads: Instrumente der Melodie
// back: Begleitung (siehe BACKINGS) · drums: x = Schlag, o = leiser Schlag · rest: Pause zwischen zwei Durchgängen in Sekunden
const TUNES = {
  // Hafenwalzer im Hauptmenü
  menu: {
    root: 67, scale: MAJOR, steps: 6, eighth: .27, swing: 0, leads: ['accordion', 'flute', 'guitar'], back: 'waltz', rest: [3, 6],
    drums: { shaker: '..o.o.', hand: 'o.....' },
    A: { chords: [0, 5, 3, 4, 0, 3, 4, 0], melody: '4:2 2:1 4:1 7:2|7:2 5:4|5:2 3:1 5:1 7:2|6:2 4:4|4:2 2:1 4:1 7:2|8:2 7:2 5:2|6:2 4:2 1:2|2:2 0:4' },
    B: { chords: [5, 2, 3, 0, 5, 2, 1, 4], melody: '9:3 8:1 7:2|6:4 4:2|5:2 7:2 5:2|4:6|9:3 8:1 7:2|6:2 7:1 6:1 4:2|5:2 3:2 1:2|4:4 -:2' },
  },
  // East Blue: hell und munter, hier beginnen Abenteuer
  east: {
    root: 62, scale: MAJOR, steps: 8, eighth: .265, swing: .1, leads: ['flute', 'accordion', 'guitar'], back: 'strum', rest: [6, 11],
    drums: { shaker: 'o.x.o.x.', hand: 'x..o..x.' },
    A: { chords: [0, 3, 0, 4, 0, 3, 4, 0], melody: '0:1 2:1 4:3 5:1 4:2|5:2 3:1 5:1 7:4|4:1 5:1 4:1 2:1 0:2 2:2|1:6 -:2|0:1 2:1 4:3 5:1 7:2|7:1 8:1 7:1 5:1 3:2 5:2|4:2 3:1 1:1 -1:2 1:2|0:6 -:2' },
    B: { chords: [5, 3, 0, 4, 5, 3, 1, 4], melody: '7:3 5:1 4:2 2:2|3:3 4:1 5:4|4:3 2:1 0:2 2:2|4:4 1:4|7:3 8:1 9:2 7:2|5:3 7:1 5:4|3:2 5:2 3:1 1:3|1:2 2:2 4:4' },
  },
  // North Blue: kühl und wiegend
  north: {
    root: 64, scale: DORIAN, steps: 6, eighth: .33, swing: 0, leads: ['flute', 'harp', 'strings'], back: 'roll', rest: [7, 12],
    drums: { hand: 'x..o..', shaker: '...o..' },
    A: { chords: [0, 6, 0, 3, 0, 6, 4, 0], melody: '0:2 4:1 4:2 3:1|3:2 1:1 1:3|2:2 1:1 0:2 2:1|3:3 5:3|4:2 7:1 7:2 6:1|6:2 5:1 3:3|4:2 3:1 1:3|0:5 -:1' },
    B: { chords: [2, 6, 3, 0, 2, 6, 4, 4], melody: '6:3 4:3|3:2 4:1 3:2 1:1|5:3 3:2 5:1|4:6|6:3 8:3|8:2 6:1 5:2 3:1|4:3 6:3|4:5 -:1' },
  },
  // West Blue: Gitarren am Lagerfeuer
  west: {
    root: 67, scale: MIXOLYDIAN, steps: 8, eighth: .285, swing: .14, leads: ['guitar', 'accordion', 'flute'], back: 'habanera', rest: [6, 11],
    drums: { shaker: 'x.o.x.o.', hand: 'x..x..o.', wood: '..o...o.' },
    A: { chords: [0, 6, 3, 0, 0, 6, 3, 0], melody: '4:3 5:1 4:2 2:2|3:3 4:1 3:2 1:2|0:1 1:1 3:2 5:2 3:2|4:6 -:2|7:3 6:1 4:2 2:2|3:3 4:1 6:2 3:2|5:2 4:1 3:1 1:2 3:2|0:6 -:2' },
    B: { chords: [3, 0, 6, 0, 3, 0, 1, 4], melody: '-:2 5:2 7:3 5:1|4:4 2:4|-:2 6:2 8:3 6:1|7:6 -:2|-:2 5:2 7:2 8:2|9:3 7:1 4:4|5:2 3:2 1:2 3:2|4:6 -:2' },
  },
  // South Blue: Inselklänge mit Holzstäben
  south: {
    root: 65, scale: MAJOR, steps: 8, eighth: .28, swing: .06, leads: ['guitar', 'flute', 'kalimba', 'accordion'], back: 'island', rest: [6, 11],
    drums: { shaker: 'o.oxo.ox', hand: 'x..x.ox.', wood: 'o.....o.' },
    A: { chords: [0, 0, 3, 4, 0, 5, 3, 0], melody: '4:2 4:1 5:2 4:1 2:2|0:3 2:5|3:2 3:1 5:2 3:1 5:2|4:6 -:2|7:2 7:1 8:2 7:1 4:2|5:3 7:5|5:1 4:1 3:2 5:1 3:1 1:2|0:6 -:2' },
    B: { chords: [5, 4, 3, 0, 5, 4, 3, 4], melody: '9:2 7:1 9:2 7:1 5:2|6:3 8:5|7:2 5:1 7:2 5:1 3:2|4:3 2:5|9:2 7:1 9:2 10:1 9:2|8:3 6:5|5:2 3:2 5:2 7:2|6:4 4:4' },
  },
  // Grand Line: großer Aufbruch
  grand: {
    root: 58, scale: MAJOR, steps: 6, eighth: .235, swing: 0, leads: ['accordion', 'horn', 'flute', 'strings'], back: 'jig', rest: [5, 10],
    drums: { low: 'x.....', hand: '...x.o', shaker: 'o.oo.o' },
    A: { chords: [0, 4, 5, 3, 0, 4, 3, 0], melody: '0:1 2:1 4:1 7:3|6:2 4:1 8:3|7:2 5:1 7:1 8:1 9:1|7:2 5:1 5:3|0:1 2:1 4:1 7:3|8:2 7:1 6:2 4:1|5:2 4:1 3:1 4:1 5:1|4:2 2:1 0:3' },
    B: { chords: [5, 2, 3, 4, 5, 2, 3, 4], melody: '9:4 7:1 8:1|9:2 8:1 6:3|7:4 5:1 6:1|8:3 4:3|9:4 11:1 10:1|9:2 8:1 6:3|7:2 5:1 3:2 5:1|4:2 6:1 8:3' },
  },
  // New World: dunkel und weit, mit großen Trommeln
  newWorld: {
    root: 62, scale: MINOR, steps: 8, eighth: .37, swing: 0, leads: ['horn', 'strings', 'harp', 'flute'], back: 'dark', rest: [6, 11],
    drums: { low: 'x.....o.', hand: '...o....' },
    A: { chords: [0, 0, 5, 6, 0, 3, 5, 4], melody: '0:4 2:3 1:1|0:2 -3:6|0:3 2:1 5:4|3:4 1:4|4:4 2:3 3:1|5:3 4:1 3:4|2:3 1:1 0:4|1:6 -:2' },
    B: { chords: [5, 6, 0, 0, 5, 6, 3, 4], melody: '7:6 5:2|6:4 3:4|4:6 2:2|4:4 0:4|5:3 7:1 9:4|8:4 6:4|5:3 3:1 5:4|4:6 -:2' },
  },
  // Merrow Deep: Glocken unter Wasser
  deep: {
    root: 61, scale: LYDIAN, steps: 8, eighth: .42, swing: 0, leads: ['glass', 'harp', 'glass', 'flute'], back: 'glassy', rest: [4, 8], drums: {},
    A: { chords: [0, 1, 0, 1, 5, 1, 5, 0], melody: '4:4 6:4|5:6 -:2|7:3 6:1 4:4|3:6 -:2|2:4 4:4|5:3 3:1 1:4|0:4 2:4|4:6 -:2' },
    B: { chords: [5, 4, 1, 0, 5, 4, 1, 0], melody: '9:4 7:4|8:4 6:4|5:4 8:4|7:6 -:2|-:4 7:4|6:4 4:4|5:4 3:4|2:6 -:2' },
  },
  // Heimathafen, solange sein Fenster offen ist: Feierabend am Kai
  town: {
    root: 62, scale: MAJOR, steps: 6, eighth: .35, swing: 0, leads: ['guitar', 'flute', 'kalimba', 'harp'], back: 'roll', rest: [5, 9], drums: { shaker: '..o..o' },
    A: { chords: [0, 5, 3, 4, 0, 5, 3, 0], melody: '4:3 2:1 4:2|5:3 4:1 2:2|3:2 5:2 7:2|6:2 4:4|4:3 5:1 7:2|9:3 7:1 5:2|5:2 3:2 1:2|2:4 -:2' },
    B: { chords: [3, 0, 1, 4, 3, 0, 4, 0], melody: '7:3 5:1 3:2|4:2 7:2 4:2|3:2 5:2 8:2|6:4 4:2|7:3 8:1 9:2|7:4 4:2|6:2 4:2 1:2|0:4 -:2' },
  },
  // Hushaven, die Insel über den Wolken (js/skyisland.js): weit und still
  sky: {
    root: 67, scale: LYDIAN, steps: 6, eighth: .4, swing: 0, leads: ['harp', 'flute', 'glass', 'strings'], back: 'roll', rest: [5, 9], drums: {},
    A: { chords: [0, 1, 0, 1, 5, 1, 4, 0], melody: '4:3 7:3|8:4 6:2|7:3 4:3|3:5 -:1|2:2 5:2 7:2|6:4 3:2|4:3 1:3|2:5 -:1' },
    B: { chords: [5, 4, 1, 0, 5, 1, 4, 0], melody: '9:4 7:2|8:3 6:3|5:2 6:2 8:2|7:5 -:1|9:3 11:3|10:4 8:2|6:2 4:2 1:2|4:5 -:1' },
  },
  // Kampf: schnell und treibend, ohne Pausen
  battle: {
    root: 62, scale: MINOR, steps: 8, eighth: .2, swing: 0, leads: ['horn', 'accordion', 'strings'], back: 'drive', rest: null,
    drums: { low: 'x..x..x.', hand: '..o.xo.o', shaker: 'o.o.o.o.', snare: '....x...' },
    A: { chords: [0, 0, 5, 6, 0, 0, 5, 6], melody: '0:1 0:1 2:1 4:3 3:1 2:1|3:2 2:1 1:1 0:4|0:1 0:1 2:1 5:3 4:1 2:1|3:4 1:3 -:1|4:1 4:1 5:1 7:3 6:1 5:1|4:2 2:1 3:1 4:4|5:2 4:1 2:1 0:2 2:2|1:3 3:3 1:2' },
    B: { chords: [3, 0, 3, 0, 5, 6, 4, 4], melody: '5:3 3:3 5:2|4:6 2:2|5:3 3:3 7:2|7:3 4:5|5:2 7:2 9:4|8:2 6:2 3:4|4:1 4:1 6:1 8:3 6:2|4:6 -:2' },
  },
};
for (const tune of Object.values(TUNES)) for (const part of [tune.A, tune.B])
  part.bars = part.melody.split('|').map(bar => {
    let at = 0;
    return bar.split(' ').flatMap(entry => {
      const [degree, length] = entry.split(':'), from = at;
      at += +length;
      return degree === '-' ? [] : [{ at: from, degree: +degree, length: +length }];
    });
  });

// ---------- Welche Stimmung gerade passt ----------
const NAMED_MOODS = { [NAMES.nw]: 'north', [NAMES.ne]: 'east', [NAMES.sw]: 'west', [NAMES.se]: 'south', [NAMES.grand]: 'grand', [NAMES.pass]: 'grand', [NAMES.newWorld]: 'newWorld', [NAMES.deep]: 'deep' };
const placeMood = () => (!game || !$('menu').hidden ? 'menu' : NAMED_MOODS[regionName(game.ship.x, game.ship.y)] || 'grand');
// Solange ein Kampf läuft und noch nicht entschieden ist
function fightIsOn() {
  const fight = document.querySelector('#dialog[open] .battle');
  return !!fight && !fight.querySelector('.battleResult');
}
const calmMood = () => tuned('mood', placeMood());
const currentMood = () => (fightIsOn() ? 'battle' : calmMood());
// Um so viele Halbtöne werden Klänge in C-Dur verschoben, damit sie zur Musik der Gegend passen (Moll: zur parallelen Durtonart)
function musicShift() {
  const { root, scale } = TUNES[calmMood()];
  // Dorisch und Mixolydisch teilen ihre Töne mit einer Durtonart auf einer anderen Stufe
  const major = scale === DORIAN ? root - 2 : scale === MIXOLYDIAN ? root - 7 : scale === LYDIAN ? root - 5 : scale === MINOR ? root + 3 : root;
  const shift = ((major % 12) + 12) % 12;
  return shift > 6 ? shift - 12 : shift;
}

// ---------- Instrumente ----------
const LEADS = {
  accordion: (bus, t, note, length, v) => heldTone(bus, t, { note, length, volume: v * .62, type: 'reed', attack: .035, release: .12, cutoff: 2100, detune: [-7, 7] }),
  flute: (bus, t, note, length, v) => {
    heldTone(bus, t, { note: note < 67 ? note + 12 : note, length, volume: v * .95, type: 'flute', attack: .05, release: .16, vibrato: 16, slide: Math.random() < .25 ? -60 : 0 });
    noise(t, { freq: 1900, length: .12, volume: v * .1, attack: .02, type: 'bandpass', bus });
  },
  horn: (bus, t, note, length, v) => heldTone(bus, t, { note: note > 69 ? note - 12 : note, length, volume: v * 1.05, type: 'horn', attack: .06, release: .2, cutoff: 1250, detune: [-3, 3], vibrato: 7 }),
  strings: (bus, t, note, length, v) => heldTone(bus, t, { note: note > 74 ? note - 12 : note, length, volume: v * .7, type: 'reed', attack: .11, release: .28, cutoff: 1500, detune: [-9, 0, 8], vibrato: 12 }),
  guitar: (bus, t, note, length, v) => pluckString(bus, t, note, Math.max(.35, length), v * 2.4),
  harp: (bus, t, note, length, v) => { pluckString(bus, t, note, length + .6, v * 1.7); pluckString(bus, t + .012, note + 12, length + .3, v * .5); },
  kalimba(bus, t, note, length, v) {
    // Weiches Holz in mittlerer Lage. Hoch und mit hellem Oberton klang es wie eine Münze nach der anderen.
    while (note > 74) note -= 12;
    tone(bus, t, { freq: noteFreq(note), length: .4 + length * .2, volume: v * 1.2, type: 'sine', attack: .014 });
    pluckString(bus, t, note, .25, v);
  },
  glass: (bus, t, note, length, v) => bellTone(t, note, 1.2 + length, v * 1.1, bus),
};
const DRUMS = {
  shaker: (bus, t, v) => noise(t, { freq: 4200 * roughly(.08), length: .055, volume: v * .02, attack: .014, type: 'bandpass', q: .9, bus }),
  hand(bus, t, v) {
    const high = roughly(.04);
    tone(bus, t, { freq: 205 * high, to: 150 * high, length: .16, volume: v * .05, type: 'sine', attack: .004 });
    noise(t, { freq: 900, length: .035, volume: v * .025, attack: .003, bus });
  },
  low(bus, t, v) {
    tone(bus, t, { freq: 92, to: 52, length: .42, volume: v * .1, type: 'sine', attack: .006 });
    noise(t, { freq: 300, length: .1, volume: v * .04, attack: .004, bus });
  },
  wood: (bus, t, v) => tone(bus, t, { freq: 760 * roughly(.02), to: 640, length: .06, volume: v * .016, type: 'sine', attack: .003 }),
  snare: (bus, t, v) => noise(t, { freq: 1700, length: .13, volume: v * .035, attack: .004, type: 'bandpass', bus }),
};

// ---------- Harmonie ----------
const degreeNote = ({ root, scale }, degree) => root + 12 * Math.floor(degree / 7) + scale[((degree % 7) + 7) % 7];
// Akkordtöne in enger Lage ab der Note low, tiefster zuerst
const chordNotes = (tune, chord, low) => [0, 2, 4].map(n => { const note = degreeNote(tune, chord + n) % 12; return low + ((note - low) % 12 + 12) % 12; }).sort((a, b) => a - b);
const bassNote = (tune, degree) => 36 + ((degreeNote(tune, degree) - 36) % 12 + 12) % 12;
// Nächster Akkordton zu einer Stufe
function nearChord(degree, chord) {
  let best = degree, distance = 9;
  for (let d = degree - 3; d <= degree + 3; d++) if ([0, 2, 4].includes((((d - chord) % 7) + 7) % 7) && Math.abs(d - degree) < distance) { best = d; distance = Math.abs(d - degree); }
  return best;
}

// Begleitung: bekommt die Spieler-Hilfen (at = Zeitpunkt einer Achtel, notes = Akkord, bass) und spielt einen Takt
const strumChord = ({ bus, notes }, t, length, v) => notes.forEach((note, n) => pluckString(bus, t + n * .013, note, length, v));
const playBass = ({ bus, eighth }, t, note, eighths, v) => {
  tone(bus, t, { freq: noteFreq(note), length: eighths * eighth * 1.25, volume: v, type: 'bass', attack: .012 });
  if (note < 43) tone(bus, t, { freq: noteFreq(note + 12), length: eighths * eighth * .7, volume: v * .3, type: 'sine', attack: .012 });     // auf kleinen Lautsprechern sonst nicht zu hören
};
const playPad = ({ bus, notes, length }, t, v) => notes.forEach(note => heldTone(bus, t, { note, length: length * .92, volume: v, type: 'triangle', attack: length * .3, release: length * .3, cutoff: 900, detune: [-5, 5] }));
const BACKINGS = {
  waltz(p) {
    playBass(p, p.at(0), p.bar % 2 ? p.fifth : p.bass, 2, .05);
    strumChord(p, p.at(2), .3, .026);
    strumChord(p, p.at(4), .25, .022);
  },
  strum(p) {
    playBass(p, p.at(0), p.bass, 3, .046);
    playBass(p, p.at(4), p.fifth, 3, .036);
    for (const [step, v, chance] of [[2, .024, 1], [3, .014, .5], [6, .024, 1], [7, .014, .6]]) if (Math.random() < chance) strumChord(p, p.at(step), .22, v);
  },
  roll(p) {
    playBass(p, p.at(0), p.bass, 5, .044);
    const [a, b, c] = p.notes, line = pick([[a, b, c, a + 12, c, b], [a, c, b, c, a + 12, c], [a, b, c, b, c, a + 12]]);
    line.forEach((note, n) => { if (n === 0 || Math.random() < .5 + p.level * .16) pluckString(p.bus, p.at(n), note, .8, n % 3 ? .027 : .035); });
  },
  habanera(p) {
    for (const [step, note, v] of [[0, p.bass, .048], [3, p.fifth, .032], [4, p.bass, .038], [6, p.fifth, .032]]) playBass(p, p.at(step), note, 1.4, v);
    strumChord(p, p.at(2), .2, .022);
    if (Math.random() < .7) strumChord(p, p.at(5), .14, .015);
    strumChord(p, p.at(7), .2, .02);
  },
  island(p) {
    for (const [step, note, v] of [[0, p.bass, .048], [3, p.fifth, .036], [6, p.bass, .036]]) playBass(p, p.at(step), note, 1.8, v);
    const [a, b, c] = p.notes;
    for (const [step, note] of [[1, b], [2, c], [4, a + 12], [5, c], [7, b]]) if (Math.random() < .55 + p.level * .13) LEADS.kalimba(p.bus, p.at(step), note, .1, .012);
    if (p.level > 1) strumChord(p, p.at(2), .16, .016);
  },
  jig(p) {
    playBass(p, p.at(0), p.bass, 2, .052);
    playBass(p, p.at(3), p.fifth, 2, .038);
    strumChord(p, p.at(2), .16, .024);
    strumChord(p, p.at(5), .16, .024);
    if (p.level > 2) playPad(p, p.at(0), .0045);
  },
  dark(p) {
    playBass(p, p.at(0), p.bass, 6, .055);
    playPad(p, p.at(0), .0075);
    const [a, b, c] = p.notes;
    [a, c, b, c].forEach((note, n) => { if (Math.random() < .35 + p.level * .15) pluckString(p.bus, p.at(n * 2 + 1), note, .9, .026); });
  },
  glassy(p) {
    if (p.bar % 2 === 0) playBass(p, p.at(0), p.bass, 7, .036);
    playPad(p, p.at(0), .008);
    for (const step of [1, 3, 6]) if (Math.random() < .4) bellTone(p.at(step), pick(p.notes) + 24, 1.6, .007, p.bus);
  },
  drive(p) {
    for (let step = 0; step < 8; step++) playBass(p, p.at(step), step === 3 || step === 6 ? p.bass + 12 : step === 7 ? p.fifth : p.bass, .8, step % 4 ? .032 : .05);
    for (const step of [0, 3, 6]) strumChord(p, p.at(step), .13, .03);
    if (p.level > 1) playPad(p, p.at(0), .006);
  },
};

// ---------- Ablauf eines Stücks ----------
// Ein Durchgang besteht aus Abschnitten: part (A oder B), level (0 = nur Begleitung bis 3 = alle), free = erfundene Melodie
const FORMS = [
  [['A', 0, 2], ['A', 1], ['A', 2], ['B', 2], ['A', 3], ['B', 1, 4, 'free'], ['A', 1], ['A', 0, 2]],
  [['B', 0, 2], ['A', 1], ['B', 2], ['A', 3], ['A', 1, 8, 'free'], ['B', 1], ['A', 2], ['A', 0, 2]],
  [['A', 1, 4, 'free'], ['A', 2], ['A', 3], ['B', 1], ['B', 2], ['A', 2], ['A', 1, 4, 'free']],
];
const BATTLE_FORMS = [
  [['A', 2], ['A', 3], ['B', 2], ['A', 2, 4, 'free'], ['B', 3], ['A', 1, 4]],
  [['A', 3], ['B', 3], ['A', 1, 4], ['A', 2], ['B', 2, 4, 'free'], ['A', 3]],
];

// Bekannte Melodie, leicht verändert: Vorschläge, geteilte und ausgelassene Töne. Der letzte Takt bleibt, damit sie ankommt.
function varied(bars, amount) {
  return bars.map((bar, b) => b === bars.length - 1 ? bar : bar.flatMap((note, n) => {
    const roll = Math.random();
    if (note.length >= 2 && roll < amount * .5) return [{ ...note, length: note.length - 1 }, { at: note.at + note.length - 1, length: 1, degree: note.degree + (Math.random() < .5 ? 1 : -1), soft: true }];
    if (note.length === 1 && n && roll < amount * .35) return [];
    if (note.length >= 2 && roll > 1 - amount * .4) return [{ ...note, grace: true }];
    return [note];
  }));
}
// Zwischenspiel: übernimmt den Rhythmus aus dem Stück und wandert schrittweise von Akkordton zu Akkordton
function invented(tune, part, bars) {
  const rhythm = [pick(part.bars), pick(tune.A.bars)];
  let degree = nearChord(randInt(3, 6), part.chords[0]);
  return Array.from({ length: bars }, (_, b) => {
    const chord = part.chords[b % part.chords.length], last = b === bars - 1;
    if (last) return [{ at: 0, length: tune.steps - 2, degree: nearChord(degree, chord) }];
    return rhythm[b % 4 === 1 || b % 4 === 3 ? 1 : 0].map(({ at, length }) => {
      const drift = degree > 8 ? -1 : degree < 1 ? 1 : pick([-1, 1]);
      degree = at === 0 || length > 2 ? nearChord(degree + drift * randInt(1, 2), chord) : degree + drift;
      return { at, length, degree };
    });
  });
}
// Spielt ein Stück Takt für Takt. Der Zustand bleibt erhalten: nach einem Kampf geht es dort weiter, wo es aufgehört hat.
function newSong(mood) {
  const tune = TUNES[mood];
  let form = [], section = null, bar = 0, leads = [], tempo = 1;
  function nextSection() {
    if (!form.length) {
      form = [...pick(mood === 'battle' ? BATTLE_FORMS : FORMS)];
      tempo = randBetween(.97, 1.03);
    }
    const [name, level, bars = 8, free] = form.shift(), part = tune[name];
    if (!leads.length) leads = [...tune.leads];
    const lead = leads.splice(level === 0 ? 0 : randInt(0, Math.min(1, leads.length - 1)), level === 0 ? 0 : 1)[0];
    section = { part, level, bars, lead, free, last: !form.length, melody: level === 0 ? null : free ? invented(tune, part, bars) : varied(part.bars, level === 1 ? .2 : .45) };
    bar = 0;
  }
  // Plant einen Takt ab t und gibt zurück, wann der nächste beginnt
  return function playBar(bus, t) {
    if (!section || bar >= section.bars) nextSection();
    const { part, level, bars, lead, free, melody, last } = section, eighth = tune.eighth * tempo, length = tune.steps * eighth;
    const at = step => t + (step + (step % 2 === 1 ? tune.swing : 0)) * eighth + Math.random() * .008;
    const ending = last && bar === bars - 1, chord = ending ? 0 : part.chords[bar % 8];
    const p = { bus, at, eighth, length, level, bar, notes: chordNotes(tune, chord, 53), bass: bassNote(tune, chord), fifth: bassNote(tune, chord + 4) };
    if (ending && tune.rest) {     // Schlussakkord, danach nur noch das Meer
      strumChord(p, t, 1.8, .032);
      playBass(p, t, p.bass, 6, .045);
    } else BACKINGS[tune.back](p);

    if (melody && !(ending && tune.rest)) for (const note of melody[bar]) {
      const pitch = degreeNote(tune, note.degree), long = note.length * eighth * .93, v = (note.soft ? .7 : 1) * roughly(.1) * .036 * (free ? .85 : 1);
      LEADS[lead](bus, at(note.at), pitch, long, v);
      if (note.grace) LEADS[lead](bus, at(note.at) - .07, degreeNote(tune, note.degree + 1), .05, v * .5);
      // Zweite Stimme darunter, wenn alle spielen
      if (level === 3 && note.length > 1) LEADS[lead === 'accordion' ? 'strings' : 'accordion'](bus, at(note.at), degreeNote(tune, nearChord(note.degree - 2, chord)), long, v * .4);
    }
    const fill = bar === bars - 1 && level > 1;
    if (!ending) Object.entries(tune.drums).forEach(([drum, pattern], n) => {
      if (level + (mood === 'battle' ? 1 : 0) <= n) return;
      [...pattern].forEach((hit, step) => {
        if (hit === '.' ? fill && drum === 'hand' && step >= tune.steps - 3 : Math.random() > .06) DRUMS[drum](bus, at(step), (hit === 'x' ? 1 : .55) * roughly(.15));
      });
    });
    bar++;
    return t + length + (ending && tune.rest ? 1.5 + randBetween(...tune.rest) : 0);
  };
}

// ---------- Überblenden: jede Stimmung hat ihren eigenen Regler ----------
const MUSIC_VOLUME = { grand: .5, newWorld: .5, battle: .6, town: .5 };      // alle anderen .62
const songs = {};                    // Stimmung -> Stück, bleibt über Wechsel hinweg erhalten
let band = null;                     // { mood, bus, next }: was gerade spielt
let fading = [];                     // ausklingende Regler: { bus, until }
function changeMusic(mood) {
  const now = audio.currentTime, toFight = mood === 'battle', fromFight = band?.mood === 'battle';
  if (band) {
    band.bus.gain.cancelScheduledValues(now);
    band.bus.gain.setTargetAtTime(0, now, toFight || fromFight ? .25 : .9);
    fading.push({ bus: band.bus, until: now + 10 });
  }
  const bus = audio.createGain();
  bus.gain.setValueAtTime(0, now);
  // Nach einem Kampf gehört der Moment zuerst dem Ergebnis
  const start = now + (toFight ? .15 : fromFight ? 1.8 : band ? 1 : .4);
  bus.gain.setTargetAtTime(MUSIC_VOLUME[mood] || .62, start - .1, toFight ? .1 : .7);
  bus.connect(musicBus);
  band = { mood, bus, next: start };
}
function scheduleMusic() {
  if (audio.state !== 'running') return;
  const now = audio.currentTime;
  fading = fading.filter(({ bus, until }) => until > now || bus.disconnect());
  const mood = currentMood();
  if (band?.bus.context !== audio) band = null;
  if (mood !== band?.mood) changeMusic(mood);
  if (!audioOn.music) return;
  if (band.next < now) band.next = now + .1;
  while (band.next < now + 1) band.next = (songs[mood] ||= newSong(mood))(band.bus, band.next);
}
