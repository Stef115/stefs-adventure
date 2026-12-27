// ---------- Klänge und Kartenzeichen für Legenden, Früchte, Heimathafen und Divisions ----------
// Alles kurz und leise, aus den Bausteinen von js/sound.js. Ohne diese Datei klingen die Züge der Früchte wie die ihrer Art (js/powerlife.js).

// Legenden: immer dieselben vier Töne. Beim Treffen bleiben sie offen, beim Beitritt lösen sie sich auf.
const LEGEND_CALL = [67, 72, 74, 79];
Object.assign(SOUNDS, {
  legendMet(t) {
    const shift = musicShift();
    thump(t, .06);
    LEGEND_CALL.forEach((note, n) => { pluckString(soundBus, t + n * .15, note + shift, .9, .07); bellTone(t + n * .15, note + 12 + shift, .6, .008); });
    brass(t + .45, [48, 55, 62].map(note => note + shift), .8, .012);
  },
  legendJoin(t) {
    const shift = musicShift();
    LEGEND_CALL.forEach((note, n) => pluckString(soundBus, t + n * .11, note + shift, .8, .07));
    thump(t + .46, .08);
    [60, 64, 67, 72, 76].forEach((note, n) => pluckString(soundBus, t + .46 + n * .035, note + shift, 1.2, .065));
    brass(t + .46, [48, 55, 64].map(note => note + shift), 1, .015);
    bellTone(t + .7, 84 + shift, .9, .014);
  },
  legendWon(t) {
    const shift = musicShift();
    thump(t, .1);
    LEGEND_CALL.forEach((note, n) => pluckString(soundBus, t + .12 + n * .09, note + shift, .7, .08));
    thump(t + .48, .09);
    brass(t + .48, [48, 55, 60, 64].map(note => note + shift), .95, .02);
    [79, 84].forEach((note, n) => bellTone(t + .6 + n * .1, note + shift, .7, .013));
  },
  // Eine Frucht erwacht: zwei Herzschläge, dann blüht ein Akkord auf
  awaken(t) {
    const shift = musicShift();
    for (const at of [0, .24]) tone(soundBus, t + at, { freq: 76, to: 52, length: .2, volume: .1, type: 'sine', attack: .015 });
    [48, 55, 64, 71].forEach((note, n) => heldTone(soundBus, t + .4 + n * .07, { note: note + shift, length: .9, volume: .016, type: 'triangle', attack: .35, release: .6, detune: [-6, 6] }));
    [76, 79, 83, 88].forEach((note, n) => bellTone(t + .75 + n * .09, note + shift, .8, .013));
  },

  // Heimathafen
  homeFound(t) {                       // Flagge hoch, darunter ein Hafenlied in sechs Tönen
    const shift = musicShift();
    for (let n = 0; n < 3; n++) noise(t + n * .08, { freq: 620 + n * 90, length: .06, volume: .03, attack: .015, type: 'bandpass' });
    [[.2, 60], [.38, 64], [.56, 67], [.74, 69], [.92, 67], [1.16, 72]].forEach(([at, note]) => pluckString(soundBus, t + at, note + shift, .8, .065));
    [48, 55, 64].forEach(note => pluck(t + 1.16, note + shift, 1.1, .022));
    bellTone(t + 1.2, 79 + shift, 1, .013);
  },
  townBuilt(t) {                       // drei Hammerschläge auf Holz, dann sitzt es
    [0, .15, .3].forEach((at, n) => { tone(soundBus, t + at, { freq: (190 + n * 14) * roughly(.04), to: 118, length: .11, volume: .065, attack: .005 }); noise(t + at, { freq: 800, length: .045, volume: .03, attack: .004, type: 'bandpass' }); });
    const shift = musicShift();
    [60, 67, 72].forEach((note, n) => pluckString(soundBus, t + .5 + n * .06, note + shift, .7, .055));
  },
  townDone(t) {                        // höchste Stufe oder eine Statue: das Hafenlied endet oben
    const shift = musicShift();
    [67, 69, 72, 76].forEach((note, n) => pluckString(soundBus, t + n * .1, note + shift, .7, .055));
    [79, 84].forEach((note, n) => bellTone(t + .4 + n * .09, note + shift, .8, .013));
  },
  guest(t) {                           // Türglocke, zwei Schritte
    const shift = musicShift();
    [79, 76].forEach((note, n) => bellTone(t + n * .13, note + shift, .5, .018));
    for (const at of [.3, .46]) tone(soundBus, t + at, { freq: 128 * roughly(.05), to: 92, length: .08, volume: .045, type: 'sine', attack: .006 });
  },
  townRaid(t) {                        // die Hafenglocke, dreimal, darunter eine tiefe Trommel
    for (const at of [0, .34, .68]) { bellTone(t + at, 62, .7, .034); thump(t + at + .02, .07); }
    brass(t + .68, [46, 53], .7, .015);
  },

  // Divisions
  divisionNew(t) {                     // leiser Trommelwirbel, zwei Pfiffe des Bootsmanns
    const shift = musicShift();
    [0, .09, .18, .34].forEach((at, n) => thump(t + at, .04 + n * .012));
    [[.4, 72, .08], [.54, 79, .3]].forEach(([at, note, length]) => heldTone(soundBus, t + at, { note: note + shift, length, volume: .026, type: 'flute', attack: .03, release: .16 }));
  },
  divisionWin(t) {                     // dasselbe Signal, weit weg
    const shift = musicShift();
    [0, .1].forEach(at => thump(t + at, .04));
    [[.12, 72, .08], [.24, 76, .08], [.36, 79, .26]].forEach(([at, note, length]) => heldTone(soundBus, t + at, { note: note + shift, length, volume: .024, type: 'flute', attack: .025, release: .18 }));
    pluckString(soundBus, t + .36, 60 + shift, .6, .04);
  },
  divisionLost(t) {                    // es sinkt ab, dazu knarrt der Rumpf
    const shift = musicShift();
    [[0, 67, .1], [.17, 63, .3]].forEach(([at, note, length]) => heldTone(soundBus, t + at, { note: note + shift, length, volume: .024, type: 'flute', attack: .03, release: .22, slide: -40 }));
    thump(t + .2, .05);
    creakSound(t + .3, .4, .045, .9);
  },
});

// ---------- Züge der einzigartigen Früchte: jeder hat seinen eigenen kurzen Klang ----------
const airSound = (t, freq, to, length, volume, q = .7) => noise(t, { freq, to, length, volume, attack: length * .45, type: 'bandpass', q });
const knock = (t, freq, volume, length = .1) => tone(soundBus, t, { freq: freq * roughly(.04), to: freq * .68, length, volume, attack: .005 });
const chime = (t, notes, step, volume, length = .5) => notes.forEach((note, n) => bellTone(t + n * step, note, length, volume));
const growl = (t, freq, length = .42, volume = .1) => tone(filterTo('lowpass', 460, 1.2), t, { freq, to: freq * .72, length, volume, type: 'sawtooth', attack: .1 });
const FRUIT_SOUNDS = {
  // Zoan
  badger(t) { growl(t, 98); for (const at of [.3, .37, .44]) airSound(t + at, 1300, 700, .09, .035, 1.3); },
  hermit(t) { knock(t, 240, .08); airSound(t + .06, 500, 260, .25, .05); knock(t + .24, 170, .09, .14); },
  walrus(t) { growl(t, 70, .5, .12); thump(t + .36, .15); splashSound(t + .4, .045, .5); },
  porcupine(t) { growl(t, 112, .3, .07); for (let n = 0; n < 6; n++) pluck(t + .2 + n * .045, 76 + n % 3 * 2, .08, .016); },
  albatross(t) { for (const at of [0, .19, .38]) airSound(t + at, 380, 700, .17, .08); heldTone(soundBus, t + .3, { note: 74, length: .3, volume: .018, type: 'flute', attack: .06, release: .2, slide: 120 }); },
  magpie(t) { for (const at of [0, .1, .2]) airSound(t + at, 600, 950, .1, .09); chime(t + .32, [79, 84, 88], .06, .024, .3); },
  lamprey(t) { airSound(t, 900, 260, .4, .055, 2); growl(t + .1, 60, .45, .09); for (const at of [.34, .5]) knock(t + at, 110, .06, .12); },
  griffin(t) { for (const at of [0, .16]) airSound(t + at, 380, 900, .16, .06); growl(t + .24, 88, .5, .11); heldTone(soundBus, t + .26, { note: 77, length: .28, volume: .014, type: 'reed', attack: .05, release: .2, slide: -180, cutoff: 1500 }); },
  kraken(t) { splashSound(t, .06, .7); growl(t + .12, 54, .7, .13); for (const at of [.4, .52, .64]) thump(t + at, .08); },
  // Paramecia
  echo(t) { [.05, .028, .015, .008].forEach((loud, n) => pluck(t + n * .17, 69, .4, loud)); },
  applause(t) { for (let n = 0; n < 13; n++) noise(t + n * .045 + randBetween(0, .025), { freq: randBetween(620, 950), length: .045, volume: .16 * Math.sin((n + 1) / 14 * Math.PI) + .03, attack: .005, type: 'bandpass', q: 1.2 }); },
  cork(t) { airSound(t, 320, 520, .18, .03); tone(soundBus, t + .18, { freq: 260, to: 620, length: .09, volume: .1, type: 'sine', attack: .006 }); knock(t + .4, 200, .05); },
  hiccup(t) { for (const [at, freq] of [[0, 300], [.3, 350]]) tone(soundBus, t + at, { freq, to: freq * 1.7, length: .1, volume: .07, type: 'sine', attack: .02 }); },
  quilt(t) { for (const at of [0, .16, .32]) airSound(t + at, 460, 300, .2, .045); [60, 64, 67].forEach((note, n) => pluck(t + .3 + n * .05, note, .6, .022)); },
  rumor(t) { for (const [at, freq] of [[0, 760], [.12, 980], [.22, 700], [.36, 1050], [.46, 820]]) airSound(t + at, freq, freq * .8, .12, .16, 2.4); },
  lullaby(t) { chime(t, [79, 76, 72, 76, 74], .17, .017, .7); },
  pendulum(t) { [0, .24, .48].forEach((at, n) => knock(t + at, n % 2 ? 300 : 380, .055, .06)); bellTone(t + .5, 60, .8, .02); },
  domino(t) { for (let n = 0; n < 9; n++) knock(t + n * (.075 - n * .003), 330 - n * 17, .035 + n * .004, .06); thump(t + .56, .12); },
  hinge(t) { creakSound(t, .34, .1, 1.1); knock(t + .36, 160, .09, .16); },
  // Logia
  fog(t) { airSound(t, 300, 620, .9, .07); heldTone(soundBus, t + .2, { note: 50, length: .5, volume: .022, type: 'horn', attack: .2, release: .35, cutoff: 480 }); },
  pollen(t) { airSound(t, 460, 850, .6, .07); chime(t + .15, [74, 76, 79], .12, .017, .5); },
  salt(t) { for (let n = 0; n < 9; n++) noise(t + n * .05 + randBetween(0, .02), { freq: 1050, to: 700, length: .055, volume: .11, attack: .01, type: 'bandpass', q: 1.2 }); airSound(t + .3, 800, 340, .4, .07); },
  ink(t) { splashSound(t, .05, .5); tone(soundBus, t + .1, { freq: 150, to: 74, length: .5, volume: .08, type: 'sine', attack: .08 }); },
  quicksilver(t) { heldTone(soundBus, t, { note: 62, length: .35, volume: .026, type: 'sine', attack: .08, release: .2, slide: 500 }); for (const [at, note] of [[.3, 74], [.37, 78], [.44, 81]]) pluck(t + at, note, .2, .016); },
  ash(t) { airSound(t, 260, 700, .6, .07); for (let n = 0; n < 6; n++) noise(t + .15 + n * .07 + randBetween(0, .04), { freq: 1100, length: .025, volume: .03, attack: .004, type: 'bandpass' }); thump(t + .4, .1); },
  aurora(t) { [62, 69, 74, 78].forEach((note, n) => heldTone(soundBus, t + n * .11, { note, length: .5, volume: .013, type: 'triangle', attack: .22, release: .45, detune: [-9, 9] })); airSound(t + .1, 700, 1500, .8, .018); },
};
// Erwacht klingt derselbe Zug tiefer unterlegt und mit zwei Glocken am Ende
for (const id in FRUIT_SOUNDS) {
  SOUNDS[id] = FRUIT_SOUNDS[id];
  SOUNDS[id + 'Awake'] = t => { FRUIT_SOUNDS[id](t); tone(soundBus, t, { freq: 72, to: 48, length: .5, volume: .07, type: 'sine', attack: .04 }); chime(t + .42, [74, 81], .08, .013, .7); };
}

// ---------- Musik: im Fenster der Stadt spielt ihr eigenes ruhiges Stück (TUNES.town in js/music.js) ----------
const TOWN_MUSIC_AFTER = 1500;         // wer nur kurz hineinschaut, soll keinen Wechsel hören
let townSince = 0;
tune('mood', mood => {
  if (mood === 'menu' || homePanel.hidden || !game.home || homeIsland()?.enemy) { townSince = 0; return mood; }
  townSince ||= performance.now();
  return performance.now() - townSince > TOWN_MUSIC_AFTER ? 'town' : mood;
});
tune('raidSound', (sound, islands) => islands.some(isHome) ? 'townRaid' : sound);

// ---------- Karte: goldene Segel für Legenden, ein Banner mit Nummer für Divisions ----------
const LEGEND_SHIP = { sail: ['#ffe58a', '#f2bd3c', '#bb7d1e'], flag: '#7a1f3d', trim: '#fff1a8', emblem: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'], mark: '#7a1f3d', hull: ['#fff1a8', '#4a1428', '#8a2a48', '#6e1f3a', '#34101e'] };
shipArts.legends = SHIPS.map((_, level) => ({ side: drawShipSide(LEGEND_SHIP, level) }));
tune('shipOwner', (owner, ship) => ship.legend ? 'legends' : owner);

const DIVISION_NUMBERS = [['.##.', '###.', '.##.', '.##.', '.##.', '.##.', '####'], ['####', '...#', '...#', '####', '#...', '#...', '####'], ['####', '...#', '...#', '.###', '...#', '...#', '####']];
// Beide Bilder für Division n. Berühmte Commander haben eigene Farben (js/commanders.js).
const drawDivisionBanner = (n, [main, light, dark, ink, tip]) => [0, 1].map(wave => sprite(p => {
  p('#0a1626', 0, 0, 3, 24); p('#d9b98a', 1, 1, 1, 22); p(tip, 1, 1, 1, 3);
  p('#0a1626', 3, 1 + wave, 16, 13); p(main, 3, 2 + wave, 15, 11); p(light, 3, 2 + wave, 15, 2); p(dark, 3, 11 + wave, 15, 2);
  stamp(p, ink, 8, 4 + wave, DIVISION_NUMBERS[n]);
}, 20, 26));
const divisionBanners = DIVISION_NUMBERS.map((_, n) => drawDivisionBanner(n, ['#2f7fd8', '#8cc4ff', '#1c559c', '#ffffff', '#d9b98a']));
on('divisionShip', (g, n, x, y, w, now) => {
  g.drawImage(tuned('divisionBanner', divisionBanners[n], n)[Math.floor(now / 320) % 2], Math.round(x + w / 2) - 2, Math.round(y) - 46 + Math.round(Math.sin(now / 500) * 1.5));
});
