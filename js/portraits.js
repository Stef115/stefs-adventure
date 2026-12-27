// ---------- Kleine Porträts der Leute und Symbole für die Inselfenster ----------
// Gesicht, Haare und Kleidung ergeben sich nur aus dem Namen und bleiben deshalb immer gleich. Dazu kommt, was jemand gerade
// ist und kann: Rolle, Haki, Teufelsfrucht, Waffe und Rang (aus der ATK). Jedes Bild wird nur einmal gemalt.
const PORTRAIT_W = 32, PORTRAIT_H = 36;
const PORTRAITS_KEPT = 700;          // so viele fertige Bilder bleiben höchstens im Speicher
const RANK_ATK = [60, 200, 700, 3000];       // ab so viel ATK sieht jemand einen Rang mächtiger aus (Rang 0 bis 4)
const SKINS = [['#f6cfa8', '#d9a67c', '#ffe4c8'], ['#eab88c', '#c98f63', '#f8d0a8'], ['#c98a5b', '#a56a40', '#dea678'], ['#8f5a38', '#6f4228', '#aa7350'], ['#ffdfc4', '#e3b594', '#fff0e0'], ['#b5794a', '#925b34', '#cd9466']];
const HAIRS = [['#2b2430', '#4d4258', '#17121b'], ['#5a3820', '#7d5231', '#3c2412'], ['#d9a63a', '#f6d674', '#a97a1e'], ['#b8402c', '#e2705a', '#862818'], ['#dfe3ec', '#ffffff', '#a9b1c2'],
  ['#2f64b0', '#5f9ce6', '#1d4280'], ['#d26c9c', '#f7a8c8', '#a0446f'], ['#2f8a5a', '#5ec48a', '#1c5c3a'], ['#7a4bb8', '#a981e6', '#54308a'], ['#d9702a', '#fba45c', '#a54c14'], ['#3f7f8c', '#6fb8c2', '#28555f']];
const SHIRTS = [['#a83a30', '#c9554a', '#7a241c'], ['#2c6a9a', '#4a8cc0', '#1b4668'], ['#3c7a48', '#5a9c64', '#27532f'], ['#7a5230', '#9c7048', '#553619'], ['#5a4a86', '#7a69a8', '#3d315f'], ['#c08a2c', '#dcaa4c', '#8a5f17'], ['#3a3c48', '#585b6a', '#24252e'], ['#c9c2b0', '#e8e2d2', '#958d7a']];
const COATS = [['#7a1f28', '#a3343e', '#4e1018'], ['#22304f', '#374a74', '#131c32'], ['#2a2430', '#453c4e', '#16121b'], ['#1f4a3a', '#33705a', '#123024'], ['#4a2a5e', '#6b4384', '#2f183e'], ['#6a4522', '#8f6438', '#452a10']];
const OUTLINE = '#1a1420', GOLD = '#e8b83e', GOLD_LIGHT = '#ffe89a', GOLD_DARK = '#9a6a18';
// Elemente der Logia-Früchte: dunkel, mittel, hell. Auch die Kampfszene (js/effects.js) malt damit.
const ELEMENTS = {
  fire: ['#c23a10', '#ff8a2a', '#ffe07a'], ice: ['#3a86c0', '#8fd8f8', '#f0fdff'], storm: ['#6a58d8', '#b8a8ff', '#fffbd0'],
  smoke: ['#5a6070', '#9aa2b4', '#e6eaf2'], sand: ['#8a6428', '#d0a45a', '#f8e2a4'],
  frost: ['#6a4a9c', '#c4b2f0', '#ffffff'], tide: ['#125a86', '#38b0d0', '#c8fbff'], lantern: ['#b84a12', '#ffb03a', '#fff2b0'], ember: ['#7a1408', '#ff5a18', '#ffd060'],
};
const EMPEROR_ELEMENTS = ['frost', 'tide', 'lantern', 'ember'];      // in der Reihenfolge von EMPERORS
const WILD_ELEMENTS = ['fire', 'ice', 'storm', 'smoke', 'sand'];
// Eine eigene Frucht (person.power) bringt ihr Element mit, siehe js/powerlife.js. Sonst entscheidet der Name.
function logiaElement({ name, power }) {
  const emperor = EMPERORS.findIndex(e => e.name === name);
  return emperor < 0 ? tuned('logiaElement', WILD_ELEMENTS[hashText(name + ' logia') % WILD_ELEMENTS.length], power) : EMPEROR_ELEMENTS[emperor];
}
const FEMININE_NAMES = new Set(GIVEN_NAMES.slice(GIVEN_NAMES.indexOf('Akane')));
const rankOf = person => (Number.isFinite(person.atk) ? RANK_ATK.filter(atk => fullAtk(person) >= atk).length : 0);

// ---------- Pinsel: b malt ein Rechteck, both spiegelt es an der Mitte, rows malt Zeilen mit der angegebenen halben Breite ----------
const brush = p => ({
  p,
  both: (c, x, y, w = 1, h = 1) => { p(c, x, y, w, h); p(c, PORTRAIT_W - x - w, y, w, h); },
  rows: (c, y, halves, grow = 0) => halves.forEach((half, r) => half + grow > 0 && p(c, 16 - half - grow, y + r, (half + grow) * 2, 1)),
});
// Umriss und Fläche in einem
function shape({ rows }, color, y, halves) {
  rows(OUTLINE, y - 1, halves, 1); rows(OUTLINE, y, halves, 1); rows(OUTLINE, y + 1, halves, 1);
  rows(color, y, halves);
}

// ---------- Kopfbedeckungen. Rollen und die Marine erkennt man an ihnen. ----------
const HATS = {
  captain({ p, both, rows }, rank) {           // Dreispitz mit Totenkopf, mit dem Rang kommen Gold und Feder
    if (rank > 1) { for (let n = 0; n < 9; n++) { p(OUTLINE, 22 + n, 4 - (n >> 1), 3, 5); p(rank > 2 ? '#ffffff' : '#e2543c', 22 + n, 5 - (n >> 1), 2, 3); } }
    rows(OUTLINE, 0, [5, 8, 9, 10, 12, 15, 16, 16, 15, 11]);
    rows('#33202c', 1, [5, 8, 9, 11, 14, 15, 14, 10]); rows('#5c3a48', 1, [4, 6, 6, 3]);
    p(rank > 1 ? GOLD : '#b98a3a', 1, 7, 30); p(rank > 1 ? GOLD_LIGHT : GOLD, 3, 7, 12); p('#1c1018', 6, 8, 20); both(OUTLINE, 1, 4, 2, 2);
    p('#f8f0e0', 13, 2, 6, 3); p('#f8f0e0', 14, 5, 4); p(OUTLINE, 14, 3, 1, 1); p(OUTLINE, 17, 3, 1, 1); p('#d8cdb4', 12, 6); p('#d8cdb4', 19, 6);
  },
  marine({ p, both, rows }, rank) {            // weiße Mütze mit blauem Band und Möwe, Offiziere mit Schirm und Gold
    rows(OUTLINE, 0, [8, 11, 12, 12, 11, 10, 10, 10]);
    rows('#ffffff', 1, [8, 11, 11, 10]); rows('#ccdaea', 4, [10]); p('#e3ecf6', 20, 2, 6, 2);
    p('#2f5fd0', 7, 5, 18, 2); p('#5f8cf0', 7, 5, 9);
    p('#2443a3', 13, 2, 2); p('#2443a3', 17, 2, 2); p('#2443a3', 15, 3, 2);
    if (!rank) return p('#1c2c6a', 7, 7, 18);
    p(OUTLINE, 6, 7, 20, 3); p('#22315f', 7, 7, 18, 2); p('#6f86c8', 9, 7, 7);
    p(GOLD, 14, 5, 4, 2); if (rank > 1) { p(GOLD, 7, 7, 18); both(GOLD_LIGHT, 9, 5, 3, 1); both(GOLD, 8, 6, 5, 1); }
  },
  archaeologist({ p, rows }) {     // Fedora
    rows(OUTLINE, 0, [5, 8, 9, 9, 10, 10, 11, 15, 16, 15]); rows('#9a6a3a', 1, [5, 8, 8, 9, 9]); p('#bd8a52', 9, 2, 7, 2); p('#7b5029', 15, 1, 2, 3);
    p('#4a2c17', 6, 6, 20, 1); p('#d8b060', 21, 5, 2, 2); rows('#9a6a3a', 7, [15, 15]); p('#bd8a52', 2, 7, 13); rows('#6f4824', 8, [12]);
  },
  shipwright({ p, rows }) {        // Schutzhelm mit Lampe
    rows(OUTLINE, 0, [6, 9, 11, 12, 12, 12, 12, 14, 14, 13]); rows('#f0b820', 1, [6, 9, 11, 11, 11, 11]); p('#ffdb62', 8, 2, 6, 4); p('#ffeea0', 14, 1, 4, 6); p('#c08a10', 24, 3, 3, 4);
    rows('#d89c14', 7, [13, 13]); p('#ffdb62', 4, 7, 10); p(OUTLINE, 13, 4, 6, 4); p('#dff6ff', 14, 5, 4, 2);
  },
  doctor({ p, rows }) {            // weiße Kappe mit rotem Kreuz
    rows(OUTLINE, 0, [9, 11, 11, 11, 11, 11, 11, 10]); rows('#ffffff', 1, [9, 10, 10, 10, 10, 9]); p('#d2dce6', 22, 2, 3, 4); rows('#c3d0dc', 6, [10]);
    p('#e03434', 15, 1, 2, 5); p('#e03434', 13, 2, 6, 2);
  },
  cook({ p, rows }) {              // Kochmütze
    p(OUTLINE, 5, 1, 22, 5); p(OUTLINE, 7, 0, 18, 1); p(OUTLINE, 7, 5, 18, 5); p('#ffffff', 6, 2, 20, 3); p('#ffffff', 8, 1, 16, 5); p('#ffffff', 8, 6, 16, 2); p('#c4ccd6', 8, 8, 16);
    for (const x of [11, 15, 19]) p('#d3dae3', x, 3, 1, 4); p('#d3dae3', 24, 2, 2, 3);
  },
  bandana({ p, rows }, rank, [main, light, dark]) {
    rows(OUTLINE, 3, [6, 8, 9, 9, 9, 9, 9]); rows(main, 4, [6, 8, 8, 8, 8]); p(light, 10, 5, 8, 2); p(dark, 8, 8, 16); for (const [x, y] of [[11, 6], [16, 4], [20, 6]]) p('#fff6e0', x, y);
    p(OUTLINE, 24, 6, 5, 4); p(OUTLINE, 26, 9, 5, 5); p(main, 24, 7, 4, 2); p(main, 27, 9, 2, 4); p(dark, 29, 10, 1, 3);
  },
  straw({ p, rows }) {
    rows(OUTLINE, 1, [6, 8, 8, 8, 8, 13, 15, 15, 14]); rows('#e6c264', 2, [6, 7, 7, 7]); p('#f8dc8c', 10, 3, 6, 2); p('#2f64b0', 8, 6, 16, 1); rows('#d9b04e', 7, [14, 14]); p('#f8dc8c', 4, 7, 12); for (let x = 4; x < 28; x += 4) p('#b88c34', x, 8, 2);
  },
  goggles({ p, both }) {           // Schutzbrille auf der Stirn
    p(OUTLINE, 7, 7, 18, 5); p('#6a4522', 7, 8, 18, 2); both(OUTLINE, 8, 6, 7, 6); both('#c8923a', 9, 7, 5, 4); both('#6fc8e8', 10, 8, 3, 2); both('#dff8ff', 10, 8);
  },
  horns({ p, both, rows }) {       // Helm mit Hörnern
    both(OUTLINE, 2, 0, 4, 6); both(OUTLINE, 4, 4, 5, 5); both('#f1e8d0', 3, 1, 2, 4); both('#d3c49c', 4, 5, 4, 2);
    rows(OUTLINE, 1, [5, 8, 9, 9, 9, 9, 9, 9]); rows('#8c98a8', 2, [5, 8, 8, 8, 8]); p('#c4ccd6', 10, 3, 5, 3); rows('#5c6878', 7, [8, 8]); for (const x of [9, 13, 17, 21]) p(GOLD, x, 7, 2);
  },
  tophat({ p, rows }, rank, [main, light]) {
    p(OUTLINE, 8, 0, 16, 9); rows(OUTLINE, 7, [13, 13, 13]); p('#2a2430', 9, 0, 14, 8); p('#4d4258', 10, 0, 3, 7); p(main, 9, 5, 14, 2); p(light, 9, 5, 5); rows('#2a2430', 8, [12]);
  },
  crown({ p, both }) {
    p(OUTLINE, 6, 3, 20, 7); for (const x of [6, 11, 18, 23]) p(OUTLINE, x, 0, 3, 4); p(OUTLINE, 14, 0, 4, 4);
    p(GOLD, 7, 5, 18, 4); for (const x of [7, 11, 19, 23]) p(GOLD, x, 1, 2, 5); p(GOLD, 15, 0, 2, 5); p(GOLD_LIGHT, 7, 5, 11); p(GOLD_DARK, 7, 8, 18); p('#e0405a', 15, 6, 2, 2); both('#5ff5ff', 10, 6, 2, 2);
  },
};
// Rechts steht, wie viele Hüte es davon gibt: häufig ist gar keiner
const LOOSE_HATS = [...Array(9), 'bandana', 'bandana', 'straw', 'goggles', 'horns', 'tophat'];

// ---------- Frisuren: back liegt hinter dem Kopf, front darüber. Unter einem Hut bleibt nur, was an den Seiten herausschaut. ----------
const HAIR_CUTS = {
  short: { front: ({ rows, p }, [h, l]) => { rows(OUTLINE, 5, [5, 8, 9, 9, 9, 9]); rows(h, 6, [5, 8, 8, 8, 8]); p(l, 11, 7, 7, 2); p(h, 8, 11, 2, 3); p(h, 22, 11, 2, 3); p(h, 10, 11, 5); } },
  spikes: { front: ({ p, rows }, [h, l, d]) => {
    for (const [x, y, w] of [[5, 5, 4], [8, 2, 5], [13, 0, 5], [18, 2, 5], [22, 5, 5]]) { for (let n = 0; n < 7; n++) p(OUTLINE, x + (n < 3 ? 1 : 0) - 1, y + n, w + (n < 3 ? 0 : 2)); for (let n = 1; n < 8; n++) p(h, x + (n < 3 ? 1 : 0), y + n, n < 3 ? w - 2 : w); p(l, x + 1, y + 2, 2, 3); }
    rows(h, 7, [8, 8, 8, 8]); p(d, 9, 11, 3, 2); p(d, 15, 11, 3); p(d, 20, 11, 3, 2); } },
  mohawk: { front: ({ p, rows }, [h, l, d]) => { rows('rgba(0, 0, 0, .25)', 7, [6, 7, 7, 7]); p(OUTLINE, 12, 0, 8, 12); p(h, 13, 0, 6, 11); p(l, 13, 0, 2, 10); p(d, 18, 2, 1, 9); } },
  long: {
    back: ({ rows }, [h, , d]) => { rows(OUTLINE, 6, [8, 10, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 12, 11]); rows(d, 7, [8, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 11]); rows(h, 7, [8, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 10, 10, 9]); },
    front: ({ rows, p, both }, [h, l]) => { rows(OUTLINE, 4, [6, 9, 10, 10]); rows(h, 5, [6, 9, 9, 9, 9, 9]); p(l, 10, 6, 6, 2); p(h, 8, 11, 6, 2); p(h, 8, 13, 3, 2); p(h, 21, 11, 3, 4); both(h, 7, 10, 2, 12); p(l, 7, 11, 1, 8); } },
  wavy: {
    back: ({ rows }, [h, , d]) => { rows(OUTLINE, 5, [9, 11, 12, 12, 13, 13, 12, 13, 14, 13, 12, 13, 14, 14, 13, 14, 15, 14, 13, 14, 14, 12]); rows(d, 6, [9, 11, 11, 12, 12, 11, 12, 13, 12, 11, 12, 13, 13, 12, 13, 14, 13, 12, 13, 12]); rows(h, 6, [9, 10, 10, 11, 11, 10, 11, 12, 11, 10, 11, 12, 11, 10, 11, 12, 11, 9]); },
    front: ({ rows, p, both }, [h, l]) => { rows(OUTLINE, 3, [6, 9, 10, 11]); rows(h, 4, [6, 9, 10, 10, 9, 9, 9]); p(l, 9, 5, 7, 2); p(h, 14, 11, 9, 2); p(h, 19, 13, 4); both(h, 6, 10, 3, 9); p(l, 6, 12, 1, 4); } },
  tail: {
    back: ({ p }, [h, l, d]) => { p(OUTLINE, 22, 4, 8, 7); p(OUTLINE, 25, 9, 6, 16); p(h, 23, 5, 6, 5); p(h, 26, 9, 4, 14); p(l, 26, 7, 2, 12); p(d, 29, 12, 1, 11); },
    front: ({ rows, p }, [h, l]) => { rows(OUTLINE, 4, [5, 8, 9, 9]); rows(h, 5, [5, 8, 8, 8, 8]); p(l, 10, 6, 7, 2); p(h, 8, 10, 3, 3); p(h, 21, 10, 3, 2); p('#d8322a', 22, 6, 2, 3); } },
  knot: { front: ({ rows, p }, [h, l]) => { p(OUTLINE, 12, 0, 8, 6); p(h, 13, 0, 6, 5); p(l, 13, 1, 3, 2); p('#f8f0e0', 13, 4, 6); rows(OUTLINE, 5, [6, 8, 9, 9]); rows(h, 6, [6, 8, 8, 8]); p(l, 10, 7, 5); p(h, 8, 10, 1, 5); p(h, 23, 10, 1, 5); } },
  afro: {
    back: ({ rows }, [h, , d]) => { rows(OUTLINE, 0, [8, 11, 13, 14, 15, 15, 16, 16, 16, 16, 16, 16, 15, 15, 14, 13, 11, 9]); rows(d, 1, [8, 11, 13, 14, 14, 15, 15, 15, 15, 15, 15, 14, 14, 13, 11, 9]); rows(h, 1, [7, 10, 11, 12, 13, 13, 13, 13, 13, 12, 12]); },
    front: ({ rows, p }, [h, l]) => { rows(h, 7, [8, 8, 8, 8]); for (const [x, y] of [[8, 3], [12, 2], [17, 3], [21, 5], [6, 7], [11, 6], [15, 7]]) p(l, x, y, 2, 1); } },
  buns: { front: ({ rows, both, p }, [h, l]) => { both(OUTLINE, 3, 1, 9, 8); both(h, 4, 2, 7, 6); both(l, 5, 3, 3, 2); rows(OUTLINE, 4, [5, 8, 9, 9]); rows(h, 5, [5, 8, 8, 8, 8]); p(h, 8, 10, 6, 2); p(h, 18, 10, 6, 2); p(h, 8, 12, 2, 4); p(h, 22, 12, 2, 4); p(l, 11, 6, 6, 2); } },
  slick: { front: ({ rows, p }, [h, l, d]) => { rows(OUTLINE, 3, [6, 9, 10, 9]); rows(h, 4, [6, 9, 9, 8, 7]); for (const x of [10, 13, 16, 19]) p(l, x, 5, 1, 4); p(d, 8, 9, 2, 4); p(d, 22, 9, 2, 4); } },
  dreads: {
    back: ({ both }, [h, l, d]) => { for (const [x, y] of [[3, 27], [6, 29], [0, 23]]) { both(OUTLINE, x, 9, 4, y - 9); both(h, x + 1, 9, 2, y - 10); for (let n = 11; n < y - 2; n += 4) both(d, x + 1, n, 2); } },
    front: ({ rows, p, both }, [h, l]) => { rows(OUTLINE, 3, [6, 9, 11, 11]); rows(h, 4, [6, 9, 10, 10, 10, 8]); for (const x of [9, 13, 17, 21]) p(l, x, 5, 1, 4); both(h, 6, 9, 2, 7); both(GOLD, 6, 15, 2); } },
  side: { front: ({ rows, p }, [h, l, d]) => { rows(OUTLINE, 3, [6, 9, 10, 9]); rows(h, 4, [6, 9, 9, 9, 8]); p(l, 9, 5, 9, 2); for (let n = 0; n < 6; n++) p(h, 8, 9 + n, 11 - n * 2, 1); p(d, 8, 14, 2, 3); p(h, 22, 9, 2, 5); } },
  bald: { front: ({ p }) => { p('rgba(255, 255, 255, .45)', 11, 10, 4, 1); p('rgba(255, 255, 255, .45)', 10, 11, 2, 1); } },
};
const CUTS = { him: ['short', 'spikes', 'mohawk', 'long', 'tail', 'knot', 'afro', 'slick', 'dreads', 'side', 'bald', 'spikes'], her: ['long', 'wavy', 'tail', 'buns', 'side', 'wavy', 'long', 'afro', 'short', 'spikes'] };

// ---------- Köpfe, Waffen und alles, was hinter jemandem zu sehen ist ----------
const JAWS = {
  round: [5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6, 5, 4], square: [6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6],
  broad: [6, 7, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 7, 6], fine: [5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6, 5, 4, 3, 2], long: [5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6, 5, 5, 4, 3],
};
const FACE_Y = 9;
const WEAPON_KINDS = [[/axe/i, 'axe'], [/harpoon|spear|halberd/i, 'spear'], [/pistol|rifle/i, 'gun'], [/hammer|club/i, 'hammer'], [/bow/i, 'bow'], [/sabers/i, 'twin']];
const weaponGlow = weapon => tuned('weaponGlow', pickWith(seeded(hashText(weapon.name)), ['#8ff0ff', '#ff8a9c', '#d0a0ff', '#ffe07a', '#a0ffb8']), weapon);
const weaponKind = weapon => tuned('weaponKind', WEAPON_KINDS.find(([name]) => name.test(weapon.name))?.[1] || 'sword', weapon);
// Waffe über der rechten Schulter. Seltene glühen in einer eigenen Farbe.
function drawCarried(p, weapon) {
  const kind = weaponKind(weapon), glow = weapon.rare ? weaponGlow(weapon) : null;
  const slant = (color, x0, y0, x1, y1, w) => { const n = Math.abs(y1 - y0); for (let s = 0; s <= n; s++) p(color, Math.round(x0 + (x1 - x0) * s / n), y0 + Math.sign(y1 - y0) * s, w); };
  const steel = glow ? ['#ffffff', glow] : ['#eef4fa', '#9fb0c2'], grip = weapon.rare ? GOLD : '#7b4a24';
  if (glow) { slant(glow + '44', 22, 30, 28, 0, 5); slant(glow + '66', 23, 30, 28, 0, 4); }
  if (kind === 'sword' || kind === 'twin') {
    for (const [x, y] of kind === 'twin' ? [[20, 4], [24, 1]] : [[24, 0]]) { slant(OUTLINE, x, 28, x + 4, y, 4); slant(steel[1], x + 1, 28, x + 5, y + 1, 2); slant(steel[0], x + 1, 28, x + 5, y + 2, 1); }
    slant(OUTLINE, 21, 24, 32, 26, 1); p(OUTLINE, 21, 23, 11, 4); p(weapon.rare ? GOLD_LIGHT : GOLD, 22, 24, 9, 2); return;
  }
  if (kind === 'gun') { slant(OUTLINE, 22, 30, 28, 2, 5); slant('#4d5666', 23, 30, 29, 3, 3); slant('#8c98a8', 23, 26, 29, 3, 1); slant(grip, 22, 33, 24, 22, 4); p(OUTLINE, 28, 1, 4, 3); if (glow) p(GOLD, 26, 12, 4, 2); return; }
  slant(OUTLINE, 22, 32, 27, 1, 4); slant(grip, 23, 32, 28, 2, 2);
  if (kind === 'axe') { p(OUTLINE, 20, 2, 12, 11); p(steel[1], 21, 3, 5, 9); p(steel[0], 21, 4, 2, 7); p(steel[1], 29, 4, 3, 7); p(grip, 26, 1, 3, 12); }
  if (kind === 'spear') { for (let n = 0; n < 9; n++) { const w = Math.min(4, 1 + (n >> 1)); p(OUTLINE, 28 - w, n, w * 2, 1); if (n) p(steel[n % 2], 29 - w, n, Math.max(1, w * 2 - 2)); } p(weapon.rare ? GOLD_LIGHT : '#d8322a', 25, 9, 5, 2); }
  if (kind === 'hammer') { p(OUTLINE, 20, 1, 12, 10); p('#6c7686', 21, 2, 11, 8); p(steel[0], 21, 2, 11, 2); p(weapon.rare ? GOLD : '#4d5666', 25, 2, 3, 8); }
  if (kind === 'bow') { for (let n = 0; n < 26; n++) { const x = 25 + Math.round(Math.sin(n / 25 * Math.PI) * 5); p(OUTLINE, x - 1, 1 + n, 4); p(weapon.rare ? GOLD : '#a8733c', x, 1 + n, 2); } p('#f0f4f8', 25, 1, 1, 26); }
}
// Element eines Logia-Nutzers: züngelt hinter den Schultern hoch
function drawElement(p, element, random) {
  const [dark, mid, light] = ELEMENTS[element];
  for (let x = 0; x < PORTRAIT_W; x++) {
    const side = Math.abs(x - 15.5) / 15.5, high = Math.round(7 + side * 17 * (.55 + .45 * Math.abs(Math.sin(x * 1.7 + random() * 1.2))));
    p(dark, x, 36 - high, 1, high); p(mid, x, 36 - Math.round(high * .72), 1, high); p(light, x, 36 - Math.round(high * .36), 1, high);
  }
  for (let n = 0; n < 9; n++) { const x = Math.floor(random() * 32), y = Math.floor(random() * 18); if (Math.abs(x - 16) > 8) { p(n % 2 ? mid : light, x, y, 1 + n % 2, 1 + n % 2); } }
}
function drawBolts(p, random, colors) {      // Blitze von Conqueror's Haki
  for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
    let x = 16 + side * (7 + k * 6);
    for (let y = 0; y < 27; y += 3) { const next = x + side * (random() < .45 ? 3 : -1.4); for (let s = 0; s < 3; s++) { const px = Math.round(x + (next - x) * s / 3); p(colors[0], px - 1, y + s, 4); p(colors[1], px, y + s, 2); if (!k) p(colors[2], px, y + s); } x = Math.max(1, Math.min(30, next)); }
  }
}
const ANIMAL_PARTS = {
  wolf({ p, both }, [h, l]) { both(OUTLINE, 5, 0, 7, 8); both(h, 6, 2, 5, 6); both('#f0a8a0', 7, 4, 3, 3); both(OUTLINE, 9, 0, 3, 2); both(l, 6, 3, 1, 4); },
  bull({ both }) { both(OUTLINE, 0, 1, 5, 8); both(OUTLINE, 2, 6, 8, 5); both('#f1e8d0', 1, 2, 2, 6); both('#d3c49c', 2, 7, 7, 2); },
  leopard({ both, p }) { both(OUTLINE, 5, 2, 6, 6); both('#e8b04a', 6, 3, 4, 4); both('#5a3010', 7, 4, 2, 2); for (const [x, y] of [[9, 13], [10, 20], [22, 20], [21, 12]]) p('rgba(90, 48, 16, .75)', x, y, 2, 2); },
  dragon({ both }) { both(OUTLINE, 5, 0, 4, 9); both('#4fbf8a', 6, 0, 2, 8); both('#c8ffd8', 6, 0, 1, 3); both('rgba(60, 170, 110, .7)', 9, 19, 2, 1); both('rgba(60, 170, 110, .7)', 10, 21, 2, 1); both('rgba(60, 170, 110, .7)', 9, 13, 1, 2); },
};

// Von Armament Haki geschwärzte Faust, auch in der Kampfszene
function drawFist(p, x, y) {
  p(OUTLINE, x, y + 1, 13, 9); p(OUTLINE, x + 1, y, 11, 11); p(OUTLINE, x + 2, y + 10, 9, 4);
  p('#2c2c40', x + 1, y + 1, 11, 9); p('#1c1c2a', x + 3, y + 10, 7, 4); p('#8a2a48', x + 3, y + 11, 7);
  for (const n of [0, 3, 6, 9]) { p('#5c5d84', x + 1 + n, y + 1, 2, 4); p('#c4c6f0', x + 1 + n, y + 1, 2); if (n) p(OUTLINE, x + n, y + 1, 1, 5); }
  p(OUTLINE, x + 1, y + 6, 8, 1); p('#4a4a6c', x + 2, y + 7, 8, 2); p('#9496c4', x + 3, y + 7, 4);
}

// ---------- Eine Person ----------
function drawPortrait(person, captain, marine) {
  const { name, role, haki = [], fruit, weapon } = person, rank = rankOf(person);
  const emperor = EMPERORS.findIndex(e => e.name === name);
  if (emperor >= 0) return drawEmperor(emperor);
  const random = seeded(hashText(name)), her = FEMININE_NAMES.has(name.split(' ').pop());
  const [skin, skinDark, skinLight] = pickWith(random, SKINS), hair = pickWith(random, HAIRS), shirt = pickWith(random, SHIRTS), coat = pickWith(random, COATS);
  const cut = HAIR_CUTS[pickWith(random, CUTS[her ? 'her' : 'him'])], jaw = JAWS[pickWith(random, her ? ['fine', 'fine', 'round'] : ['round', 'square', 'broad', 'long', 'square'])];
  const eyes = pickWith(random, ['#241a28', '#3a2a20', '#2a5a9a', '#2f7a4a', '#7a3a1c', '#6a3a9a']), look = Math.floor(random() * 5), beard = her ? 9 : Math.floor(random() * 11), mark = Math.floor(random() * 13), mouth = Math.floor(random() * 7), outfit = Math.floor(random() * 6), ring = random() < .35;
  const loose = pickWith(random, LOOSE_HATS), build = her ? 0 : 1 + Math.floor(random() * 2), animal = pickWith(random, Object.keys(ANIMAL_PARTS)), auraSeed = seeded(hashText(name) + 3);
  const hat = HATS[role] ? role : marine ? 'marine' : captain ? 'captain' : loose;
  return sprite(p => {
    const b = brush(p), { both, rows } = b, isStrong = rank > 1;
    // Hinter der Person: Element, Haki, Waffe
    if (fruit === 'logia') drawElement(p, logiaElement(person), auraSeed);
    if (haki.includes('conqueror')) drawBolts(p, auraSeed, ['#2a0410', '#d8203a', '#ffb0b8']);
    if (weapon) drawCarried(p, weapon);
    cut.back?.(b, hair);

    // Schultern und Kleidung
    const wide = [0, 2, 3][build], body = [5, 8 + wide, 10 + wide, 11 + wide, 12 + wide, 12 + wide, 12 + wide, 12 + wide, 12 + wide];
    if (isStrong) {                    // Mantel über den Schultern, ab Rang 3 mit Pelz
      const [c, l, d] = marine ? ['#e6eef8', '#ffffff', '#b4c6dc'] : coat;
      shape(b, d, 26, [9, 13, 15, 15, 15, 15, 15, 15, 15, 15]); rows(c, 26, [9, 13, 14, 14, 14, 14, 14, 14, 14, 14]); p(l, 3, 28, 4, 8); both(d, 7, 29, 1, 7);
    }
    p(OUTLINE, 11, 22, 10, 6); p(skinDark, 12, 22, 8, 6);
    const [cloth, clothLight, clothDark] = marine ? ['#eef4fb', '#ffffff', '#c0d0e2'] : captain ? COATS[0] : role === 'doctor' || role === 'cook' ? ['#e6ebf1', '#ffffff', '#b8c2ce'] : shirt;
    const chest = isStrong ? body.map(half => Math.min(half, 9)) : body;
    shape(b, cloth, 27, chest); p(clothLight, 16 - chest[3], 30, 3, 6); both(clothDark, 16 - chest[4], 33, 1, 3);
    if (marine) {                     // Matrosenkragen, Offiziere mit Krawatte und Orden
      for (let n = 0; n < 6; n++) both('#2f5fd0', 9 + n, 27 + n, 3, 2);
      p(skinDark, 13, 26, 6, 3); p('#2f5fd0', 15, 30, 2, 6); p('#5f8cf0', 14, 30, 4, 2);
      if (isStrong) { p('#1c2c6a', 15, 30, 2, 6); p(GOLD, 9, 32, 3, 2); p('#e0405a', 9, 31, 3); if (rank > 2) p(GOLD, 9, 34, 3, 2); }
    } else if (role === 'doctor') { both('#ffffff', 11, 27, 2, 9); p('#3d8fb0', 13, 28, 6, 8); p('#2a2f3a', 12, 27, 1, 6); p('#2a2f3a', 19, 27, 1, 6); p('#c4ccd6', 11, 32, 3, 3); }
    else if (role === 'cook') { p('#d8322a', 11, 26, 10, 3); p('#ff7a6a', 11, 26, 6); p('#d8322a', 17, 29, 3, 3); for (const y of [31, 34]) both('#2a2f3a', 13, y); }
    else if (role === 'shipwright') { both('#3f6f9c', 10, 27, 3, 9); p('#3f6f9c', 10, 32, 12, 4); p(GOLD, 10, 32, 2, 1); p(GOLD, 20, 32, 2, 1); p('#c99458', 14, 33, 4, 1); }
    else if (role === 'archaeologist') { for (let n = 0; n < 5; n++) both('#7b5029', 11 + n, 27 + n, 2, 2); p(skinDark, 14, 27, 4, 2); p('#8fe8ff', 15, 32, 2, 2); p('#3a86c0', 14, 31, 4, 1); }
    else if (captain) { for (let n = 0; n < 6; n++) both(GOLD, 10 + n, 27 + n, 1, 3); p('#f8f0e0', 13, 27, 6, 5); p('#d8cdb4', 14, 30, 4, 4); p('#d8322a', 5, 33, 22, 2); p(GOLD, 14, 33, 4, 2); }
    else if (outfit === 0) { for (let n = 0; n < 7; n++) p(n < 4 ? skin : skinDark, 12 + (n >> 1), 27 + n, 8 - (n >> 1) * 2); p(skinDark, 15, 29, 1, 5); both(clothDark, 11, 27, 1, 9); }      // offenes Hemd
    else if (outfit === 1) { for (let n = 0; n < 9; n++) { p(clothLight, 20 - n, 27 + n, 2); if (n < 5) p('#f8f0e0', 12 + n, 27 + n, 2); } p(clothDark, 5, 34, 22, 2); }      // Kimono
    else if (outfit === 2) for (const y of [29, 31, 33, 35]) p('#f8f0e0', 16 - chest[Math.min(8, y - 27)], y, chest[Math.min(8, y - 27)] * 2);      // Streifen
    else if (outfit === 3) { p('#8c98a8', 9, 28, 14, 8); p('#c4ccd6', 10, 28, 5, 6); p('#5c6878', 15, 29, 2, 7); both(OUTLINE, 5, 27, 5, 6); both('#8c98a8', 5, 28, 4, 4); both('#dfe6ee', 5, 28, 3); }      // Rüstung
    else if (outfit === 4) { p(clothDark, 9, 25, 14, 4); p(clothLight, 9, 25, 9); p(clothDark, 18, 29, 4, 6); p(clothLight, 18, 29, 1, 6); }      // Schal
    else { both(clothDark, 10, 24, 3, 6); both(cloth, 9, 24, 2, 5); p('#f8f0e0', 13, 27, 6, 9); p(clothDark, 15, 28, 2, 8); }      // hoher Kragen
    if (rank === 1 && !marine) { p('#5a3418', 7, 29, 2, 2); for (let n = 0; n < 8; n++) p('#7b4a24', 8 + n * 2, 28 + n, 3); p(GOLD, 14, 31, 2, 2); }
    if (isStrong) {
      both(OUTLINE, 1, 26, 8, 4); both(GOLD, 2, 27, 6, 2); both(GOLD_LIGHT, 2, 27, 3); for (const x of [2, 4, 6]) both(GOLD_DARK, x, 29, 1, 2);
      if (rank > 2) { const [f, s] = marine ? ['#ffffff', '#c8d4e4'] : pickWith(auraSeed, [['#f4ecdc', '#cbbb9c'], ['#4a4452', '#2c2832'], ['#e2b86a', '#b0863c']]);
        for (let n = 0; n < 8; n++) { both(OUTLINE, 3 + n, 24 + (n % 2) + (n < 3 ? 1 : 0), 2, 6); both(n % 2 ? f : s, 3 + n, 25 + (n % 2) + (n < 3 ? 1 : 0), 2, 4); both(f, 3 + n, 26, 1, 2); } p(GOLD, 14, 29, 4, 2); }
      if (rank > 3) for (let n = 0; n < 5; n++) both(n % 2 ? GOLD : GOLD_LIGHT, 11 + n, 29 + (n >> 1), 1, 2);      // schwere Goldkette
    }
    // Gestählte Faust
    if (haki.includes('armament')) drawFist(p, 0, 22);

    // Kopf
    both(OUTLINE, 6, 14, 3, 6); both(skin, 7, 15, 2, 4); both(skinDark, 7, 17, 1, 2);
    shape(b, skin, FACE_Y, jaw);
    jaw.forEach((half, r) => { p(skinDark, 16 + half - (r > 10 ? 3 : 2), FACE_Y + r, r > 10 ? 3 : 2); if (r > jaw.length - 3) p(skinDark, 16 - half, FACE_Y + r, half * 2); });
    p(skinLight, 10, 13, 2, 3); p(skinDark, 10, 12, 12);
    if (her) both('#f08a80', 10, 19, 2);
    // Augen und Brauen
    const senses = haki.includes('observation'), iris = senses ? '#19d8f0' : fruit === 'zoan' ? '#f0b010' : eyes, eyeH = look === 1 ? 2 : 3;
    if (mark === 0 && !senses) { p(OUTLINE, 9, 14, 14, 1); both(OUTLINE, 10, 14, 5, 4); both('#3a4660', 11, 15, 3, 2); both('#8fa4c8', 11, 15); }      // dunkle Brille
    else {
      both('#ffffff', 11, 15 + 3 - eyeH, 3, eyeH); both(iris, 12, 15 + 3 - eyeH, 2, eyeH); both(fruit === 'zoan' ? '#1a1014' : senses ? '#ffffff' : '#140e18', fruit === 'zoan' ? 12 : 13, 16, 1, fruit === 'zoan' ? 2 : 1); if (!senses) both('#ffffff', 12, 15 + 3 - eyeH);
      both(her ? OUTLINE : skinDark, 10, 14 + 3 - eyeH, 4, 1); if (her) both(OUTLINE, 10, 15);
      if (senses) { both('rgba(60, 230, 255, .55)', 8, 15, 3, 2); both('rgba(60, 230, 255, .3)', 5, 14, 4, 1); both('rgba(140, 250, 255, .5)', 11, 18, 3, 1); }
    }
    const brow = hair[2];
    if (look === 2) { both(brow, 10, 13, 2); both(brow, 12, 14, 3); } else if (look === 3) { both(brow, 10, 12, 4, 2); both(brow, 13, 13, 2); } else if (look !== 4 || her) both(brow, 10, 13, 4); else { both(brow, 9, 12, 5, 2); }
    p(skinDark, 15, 17, 2, 2); p(skinDark, 14, 19, 4); p(skinLight, 15, 17, 1, 2);
    // Mund
    if (mouth === 0) { p(OUTLINE, 12, 21, 8, 3); p('#ffffff', 13, 21, 6, 2); p('#c8d0d8', 15, 21, 1, 2); p('#c8d0d8', 17, 21, 1, 2); if (ring) p(GOLD, 14, 21, 1, 2); }      // breites Grinsen
    else if (mouth === 1) { p('#7a2f2a', 13, 21, 6); p('#7a2f2a', 18, 20, 2); }
    else if (mouth === 2) { p('#7a2f2a', 13, 22, 6); p('#7a2f2a', 12, 23); p('#7a2f2a', 19, 23); }
    else if (mouth === 3 && !her) { p('#7a2f2a', 13, 21, 6); p('#6a4522', 18, 21, 6, 2); p('#ff7a2a', 23, 21, 1, 2); p('rgba(230, 234, 240, .7)', 24, 17, 2, 3); p('rgba(230, 234, 240, .5)', 25, 13, 2, 4); }      // Zigarre
    else p(her ? '#c23a4a' : '#8a3a34', 14, 21, 4, her ? 2 : 1);
    if (fruit === 'zoan') { p('#7a2f2a', 12, 21, 8); both('#ffffff', 13, 21, 1, 3); }
    // Bart
    const [h, hl, hd] = hair;
    if (beard === 0) { rows(OUTLINE, 20, [8, 8, 8, 8, 8, 7, 6, 4]); rows(h, 19, [7, 7, 7, 7, 7, 6, 5, 3]); both(hl, 10, 20, 1, 4); p(OUTLINE, 13, 21, 6); p('#c86a5a', 14, 21, 4); p(hd, 14, 24, 4, 1); }
    if (beard === 1) { p(h, 13, 23, 6, 3); p(hd, 14, 26, 4); p(OUTLINE, 13, 26); p(OUTLINE, 18, 26); }
    if (beard === 2) { both(h, 10, 20, 6, 2); both(h, 8, 19, 2, 2); both(hl, 11, 20, 3); }      // Schnurrbart
    if (beard === 3) for (const [x, y] of [[11, 21], [13, 23], [16, 24], [19, 23], [21, 21], [12, 22], [18, 22], [15, 23]]) p(hd, x, y);
    if (beard === 4) { rows(h, 18, [8, 8, 8, 7]); p(skin, 11, 18, 10, 4); p(skinDark, 14, 19, 4); p('#8a3a34', 13, 21, 6); rows(h, 23, [6, 5, 3, 2, 2, 2]); p(GOLD, 14, 27, 4); p(h, 15, 28, 2, 2); }      // Zopfbart
    // Narben, Augenklappe, Bemalung
    if (mark === 1 || mark === 2) { p('#b04a40', 20, 11, 1, 10); p('#e89080', 21, 12, 1, 8); }
    if (mark === 3) { for (let n = 0; n < 5; n++) { p('#b04a40', 9 + n, 18 + n); p('#b04a40', 13 - n, 18 + n); } }
    if (mark === 4 && !senses) { p(OUTLINE, 8, 12, 16, 1); p(OUTLINE, 17, 13, 6, 6); p('#3a3040', 18, 14, 4, 3); }
    if (mark === 5) { p('#f8f0e0', 13, 17, 6, 2); p('#d8c8a8', 15, 17, 1, 2); }      // Pflaster auf der Nase
    if (mark === 6) { both('#c23a4a', 9, 18, 3); both('#c23a4a', 9, 20, 2); }
    if (mark === 7) { p('#b04a40', 12, 19, 8); for (const x of [13, 16, 19]) p('#b04a40', x, 18, 1, 3); }      // genähte Narbe
    if (fruit === 'paramecia') {      // violetter Strudel auf der Wange und schwebende Ringe
      stamp(p, '#8a3fd0', 18, 17, ['.###.', '#...#', '#.#.#', '#.##.', '.#...']);
      for (const [x, y] of [[1, 9], [25, 14], [2, 19], [26, 3]]) { p('#c48aff', x + 1, y, 3); p('#c48aff', x, y + 1, 1, 3); p('#8a3fd0', x + 4, y + 1, 1, 3); p('#8a3fd0', x + 1, y + 4, 3); }
    }
    // Haare und Hut
    if (hat && hat !== 'goggles') {
      if (cut !== HAIR_CUTS.bald) { p(h, 8, 10, 2, 6); p(h, 22, 10, 2, 6); p(hl, 8, 10, 1, 4); if (cut.back && cut !== HAIR_CUTS.tail) both(h, 7, 12, 2, 10); }
    } else cut.front(b, hair);
    if (hat) HATS[hat](b, rank, shirt);
    else if (rank > 3) HATS.crown(b);
    if (fruit === 'zoan') ANIMAL_PARTS[animal](b, hair);
    if (ring) { p(GOLD, 7, 19, 1, 2); p(GOLD_LIGHT, 24, 19, 1, 2); }
  }, PORTRAIT_W, PORTRAIT_H);
}

// ---------- Die vier Kaiser: jeder mit eigenem Gesicht, eigener Krone und eigener Macht ----------
const EMPEROR_FACES = [
  function (b, random) {               // Marrow Queen Ysolde: bleich, weiße Haare, Krone aus Knochen, violettes Licht
    const { p, both, rows } = b, bone = '#f6efdc', boneDark = '#c2b498';
    HAIR_CUTS.wavy.back(b, ['#ece6fa', '#ffffff', '#b0a4d0']);
    shape(b, '#2a1838', 27, [7, 12, 14, 15, 15, 15, 15, 15, 15]); p('#4b2f6b', 2, 30, 4, 6);
    for (const [y, half] of [[28, 11], [31, 10], [34, 9]]) { both(OUTLINE, 16 - half, y - 1, half - 1, 3); both(bone, 16 - half, y, half - 1, 1); }      // Rippen als Kragen
    p(OUTLINE, 14, 24, 4, 12); p(bone, 15, 26, 2, 10); p('#d8b8f8', 12, 22, 8, 3);
    both(OUTLINE, 2, 21, 5, 9); both(bone, 3, 22, 2, 7); both(boneDark, 5, 24, 1, 5);
    shape(b, '#efe6f4', FACE_Y, JAWS.fine); JAWS.fine.forEach((half, r) => p('#c6b4d8', 14 + half, FACE_Y + r, 2)); both('#b89cd0', 10, 19, 2, 2);
    both(OUTLINE, 10, 14, 5, 4); both('#ffffff', 11, 15, 3, 2); both('#b040ff', 12, 15, 2, 2); both('#f0c8ff', 12, 15); both('#8a4fc0', 9, 13, 3); both('rgba(190, 90, 255, .6)', 8, 16, 2); both('#5a2a80', 11, 18, 1, 3);
    p('#c6b4d8', 15, 18, 2); p('#7a1f4d', 13, 21, 6, 1); p('#c23a7a', 14, 22, 4, 1);
    rows('#ece6fa', 7, [8, 8, 9, 9]); both('#ece6fa', 7, 10, 3, 12); both('#ffffff', 7, 11, 1, 9); p('#ece6fa', 10, 11, 4, 2);
    both(OUTLINE, 6, 0, 4, 9); both(OUTLINE, 11, 0, 3, 7); p(OUTLINE, 14, 0, 4, 7); both(bone, 7, 1, 2, 7); both(bone, 12, 2, 1, 5); p(bone, 15, 0, 2, 6); both(boneDark, 8, 3, 1, 5);
    p(OUTLINE, 7, 6, 18, 4); p(bone, 8, 7, 16, 2); p(boneDark, 8, 8, 16); p('#b040ff', 15, 6, 2, 3); p('#f0c8ff', 15, 6);
  },
  function (b) {                       // Gorvan the Tidebreaker: Riese mit einem Bart wie eine Brandung, Dreizack
    const { p, both, rows } = b, sea = '#2f8fb8', foam = '#dffaff', deep = '#17506e';
    p(OUTLINE, 26, 2, 5, 34); p(GOLD, 27, 6, 2, 30); p(OUTLINE, 23, 0, 9, 10); p(GOLD_LIGHT, 24, 0, 1, 7); p(GOLD_LIGHT, 27, 0, 2, 9); p(GOLD_LIGHT, 31, 0, 1, 7); p(GOLD, 24, 7, 8, 2);
    shape(b, '#24506a', 25, [9, 14, 15, 15, 15, 15, 15, 15, 15, 15, 15]); for (let y = 27; y < 36; y += 2) for (let x = 1 + y % 4; x < 31; x += 4) { p('#3f86a0', x, y, 2); p('#1a3a50', x, y + 1, 3); }
    both(OUTLINE, 0, 24, 9, 7); both(GOLD, 0, 25, 8, 5); both(GOLD_LIGHT, 1, 25, 5, 2); both(GOLD_DARK, 0, 29, 8);
    shape(b, '#b87a50', FACE_Y, [7, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 8, 8, 7]); both('#9a5f3a', 8, 16, 2, 3); p('#d89a70', 10, 12, 4, 2);
    both(foam, 9, 13, 6, 2); both('#8fd0e4', 10, 14, 4); both('#ffffff', 11, 16, 3, 2); both('#0f6a90', 12, 16, 2, 2); p('#9a5f3a', 14, 17, 4, 4); p('#d89a70', 14, 17, 1, 2);
    p('#b04a40', 20, 11, 1, 9); p('#e89080', 21, 12, 1, 7);
    rows(OUTLINE, 20, [10, 11, 11, 11, 11, 11, 10, 10, 9, 8, 7, 6, 4]); rows(sea, 20, [9, 10, 10, 10, 10, 10, 9, 9, 8, 7, 6, 5, 3]);
    for (const [x, y, w] of [[7, 21, 4], [12, 23, 4], [18, 22, 5], [9, 25, 4], [15, 26, 5], [20, 25, 4], [12, 28, 4], [17, 29, 3], [14, 31, 3]]) { p(foam, x, y, w); p(foam, x - 1, y + 1); p(deep, x, y + 2, w - 1); }
    both(foam, 9, 20, 6); p(OUTLINE, 13, 22, 6, 1);
    both(sea, 6, 10, 3, 11); both('#6fd0e8', 6, 11, 1, 7);
    rows(OUTLINE, 1, [6, 9, 10, 10, 10, 10, 10, 10, 10]); rows('#c8923a', 2, [6, 9, 9, 9, 9, 9, 9]); p(GOLD_LIGHT, 9, 3, 6, 3); p(GOLD_DARK, 7, 8, 18); p('#5ff5ff', 14, 5, 4, 3); p('#ffffff', 14, 5, 2);
    both(OUTLINE, 2, 0, 6, 8); both('#e2705a', 3, 1, 2, 5); both('#ffb09a', 3, 1, 1, 4); both('#e2705a', 5, 4, 3, 2);      // Korallen am Helm
  },
  function (b) {                       // Hollow-Eyed Tenzai: leere Augen, Strohhut voller Laternen
    const { p, both, rows } = b;
    shape(b, '#3a2358', 26, [8, 12, 14, 15, 15, 15, 15, 15, 15, 15]); p('#5e3f86', 2, 29, 4, 7); for (let n = 0; n < 10; n++) { p('#e8b83e', 21 - n, 26 + n, 2); p('#d8322a', 23 - n, 26 + n, 1); if (n < 6) p('#e8b83e', 10 + n, 26 + n, 2); }
    shape(b, '#d8c6b0', FACE_Y, JAWS.long); JAWS.long.forEach((half, r) => p('#a8907a', 13 + half, FACE_Y + r, 3)); both('#a8907a', 10, 19, 2, 4);
    both(OUTLINE, 9, 13, 6, 6); both('#0a0410', 10, 13, 4, 6); both('#ff9a2a', 11, 15, 2, 2); both('#fff2b0', 12, 15); both('#5a3a4a', 9, 19, 5); both('#0a0410', 11, 19, 1, 3);
    p('#a8907a', 15, 18, 2, 2); p('#5a2a2a', 12, 22, 8); both('#5a2a2a', 11, 21); for (const x of [13, 15, 17]) p('#5a2a2a', x, 21, 1, 3);
    both('#1a1420', 7, 10, 3, 18); both('#3a3048', 7, 11, 1, 15); p('#1a1420', 14, 24, 4, 6); p('#3a3048', 14, 24, 1, 5);
    rows(OUTLINE, 0, [3, 5, 7, 9, 11, 13, 15, 16, 16, 16, 15]); rows('#c89a4a', 1, [3, 5, 7, 9, 11, 13, 15, 15, 14]); for (let n = 0; n < 7; n++) p('#f0cc7a', 14 - n * 2, 1 + n, 2 + n); for (const x of [5, 9, 13, 17, 21, 25]) p('#8a6420', x, 8, 2, 1); p('#d8322a', 14, 2, 4, 2);
    for (const [x, y] of [[0, 11], [26, 11], [1, 21], [25, 22]]) { p(OUTLINE, x, y, 6, 8); p('#ff7a1e', x + 1, y + 1, 4, 6); p('#ffd05a', x + 1, y + 2, 4, 3); p('#fff6c8', x + 2, y + 3, 2, 2); p('#8c1f1a', x + 1, y + 1, 4); p('#8c1f1a', x + 1, y + 6, 4); }
  },
  function (b, random) {               // Ashen King Dragomir: verkohlte Haut voller Glut, Flammen statt Haaren, schwarze Krone
    const { p, both, rows } = b;
    for (let x = 4; x < 28; x++) { const high = Math.round(8 + 7 * Math.abs(Math.sin(x * 1.3 + 1)) - Math.abs(x - 15.5) * .3); p('#c23a10', x, 14 - high, 1, high + 8); p('#ff8a2a', x, 14 - Math.round(high * .7), 1, high + 4); p('#ffe07a', x, 14 - Math.round(high * .35), 1, high); }
    shape(b, '#17131b', 26, [9, 14, 15, 15, 15, 15, 15, 15, 15, 15]); for (let n = 0; n < 12; n++) { both(OUTLINE, n, 23 + (n % 2), 2, 8); both(n % 2 ? '#3a3340' : '#251f2a', n, 24 + n % 2, 2, 6); } both('#54495c', 1, 25, 1, 3); both('#54495c', 5, 25, 1, 3);
    both(GOLD, 10, 28, 2, 2); p('#ff5a18', 13, 30, 6, 4); p('#ffd060', 14, 31, 4, 2); p(OUTLINE, 12, 29, 8, 1); p(GOLD, 13, 34, 6, 1);
    shape(b, '#3d3238', FACE_Y, JAWS.broad); JAWS.broad.forEach((half, r) => p('#261e24', 13 + half, FACE_Y + r, 3)); p('#5c4c54', 9, 13, 3, 4);
    for (const [x, y, w, h] of [[10, 18, 1, 3], [11, 20, 2, 1], [12, 21, 1, 2], [20, 11, 1, 3], [21, 13, 1, 1], [19, 19, 3, 1], [21, 20, 1, 3], [15, 9, 1, 3], [16, 11, 1, 2]]) { p('#ff5a18', x, y, w, h); p('#ffd060', x, y); }
    both(OUTLINE, 9, 13, 6, 2); both(OUTLINE, 10, 15, 5, 3); both('#ff5a18', 10, 15, 4, 2); both('#fff2b0', 12, 15, 2, 2); both('rgba(255, 120, 30, .6)', 6, 14, 4); both('#17131b', 8, 11, 4, 2); both('#17131b', 11, 12, 4, 2);
    p('#261e24', 14, 18, 4, 2); rows('#17131b', 20, [8, 8, 8, 8, 7, 6, 5, 3]); p('#ff5a18', 13, 22, 6, 1); for (const x of [13, 16, 18]) p('#ffd060', x, 22); both('#3a3340', 9, 20, 1, 4);
    both(OUTLINE, 4, 0, 4, 10); both(OUTLINE, 9, 1, 4, 8); p(OUTLINE, 13, 0, 6, 8); both('#4a4052', 5, 0, 2, 9); both('#4a4052', 10, 2, 2, 6); p('#4a4052', 14, 0, 4, 7); p(OUTLINE, 5, 7, 22, 4); p('#5a5064', 6, 8, 20, 2); p('#7a6e86', 6, 8, 9);
    p('#ff5a18', 14, 7, 4, 3); p('#ffd060', 15, 8, 2, 1); both('#ff5a18', 9, 8, 2, 2);
  },
];
function drawEmperor(n) {
  return sprite(p => {
    const random = seeded(77 + n);
    drawElement(p, EMPEROR_ELEMENTS[n], random);
    drawBolts(p, random, ['#2a0410', '#d8203a', '#ffb0b8']);
    EMPEROR_FACES[n](brush(p), random);
  }, PORTRAIT_W, PORTRAIT_H);
}

const portraitArts = new Map();
function copyCanvas(art, className) {
  const c = makeCanvas(art.width, art.height);
  c.className = className;
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d').drawImage(art, 0, 0);
  return c;
}
// Dieselbe Person sieht immer gleich aus. Ein neues Bild entsteht nur, wenn sich etwas Sichtbares ändert.
function portraitArt(person, { captain = false, marine = false } = {}) {
  const { name, role, haki = [], fruit, power, weapon } = person, own = tuned('portraitArt', null, name);
  if (own) return own;               // wer sein eigenes Gesicht hat, siehe js/legends.js
  const id = [name, role, captain, marine, haki.join(), fruit, fruit === 'logia' && power, weapon?.name, weapon?.rare, rankOf(person)].join('|');
  if (!portraitArts.has(id)) {
    if (portraitArts.size >= PORTRAITS_KEPT) for (const old of [...portraitArts.keys()].slice(0, PORTRAITS_KEPT / 2)) portraitArts.delete(old);
    portraitArts.set(id, drawPortrait(person, captain, marine));
  }
  return portraitArts.get(id);
}
const portrait = (person, looks) => copyCanvas(portraitArt(person, looks), 'portrait');

// Bild auf dem großen Steckbrief: je gefährlicher jemand ist, desto wilder der Hintergrund. Wer viel wert ist, bekommt ein Siegel.
const POSTER_W = 49, POSTER_H = 39;
const POSTER_SKIES = [['#a9cbd8', '#c3dbd6', '#d7dfc4'], ['#7fb4cc', '#a9cfd2', '#e6dcb0'], ['#e8b070', '#f2cc88', '#f8e4b4'], ['#8a2c28', '#b8463a', '#e07a4c'], ['#2a1626', '#5a1c34', '#a8323c']];
function posterArt(person, looks) {
  const emperor = EMPERORS.findIndex(e => e.name === person.name), rank = emperor < 0 ? rankOf(person) : 4;
  const sky = emperor < 0 ? POSTER_SKIES[rank] : [['#1a1030', '#4a2a70', '#8a5cb8'], ['#06283c', '#125a78', '#38a0b8'], ['#1c0c2c', '#5a2038', '#c86a20'], ['#0c0608', '#4a0e0c', '#b8380e']][emperor];
  const c = makeCanvas(POSTER_W, POSTER_H), g = c.getContext('2d'), cx = POSTER_W / 2, cy = 17;
  g.drawImage(pixelArt(POSTER_W, POSTER_H, (x, y) => {
    if (rank > 1) {                  // Strahlen hinter dem Kopf
      const turn = Math.atan2(y - cy, x - cx) / Math.PI * (rank > 2 ? 9 : 7) + hashText(person.name) % 7, far = Math.hypot(x - cx, y - cy) / 26;
      return ink(sky[Math.max(0, Math.min(2, Math.round(2 - far * 1.6 + (Math.floor(turn) % 2 ? .6 : -.4) + dither(x, y) * .7)))]);
    }
    if (y > 25) return ink(['#3f7f9c', '#5fa3b8', '#8cc4cc'][Math.max(0, Math.min(2, Math.round(1 + dither(x >> 1, y) * 2.2 - (y - 30) / 8)))]);      // Meer
    return ink(sky[Math.max(0, Math.min(2, Math.round(y / 12 + dither(x, y) * .8)))]);
  }), 0, 0);
  const paint = (color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  if (rank < 2) for (const [x, y] of [[4, 6], [39, 10], [2, 17]]) stamp(paint, 'rgba(255, 255, 255, .8)', x, y, ['.###..', '######']);
  g.drawImage(portraitArt(person, looks), 8, POSTER_H - PORTRAIT_H);
  if (rank > 2) {                    // Siegel der Marine aus Wachs, bei Kaisern eine Krone
    const x = POSTER_W - 12, y = POSTER_H - 12;
    paint('#5a1014', x + 1, y, 9, 11); paint('#5a1014', x, y + 1, 11, 9); paint('#b8242a', x + 1, y + 1, 9, 9); paint('#e8605c', x + 2, y + 1, 6);
    stamp(paint, '#ffe0a0', x + 2, y + 3, emperor < 0 ? ['.#####.', '#######', '#..#..#', '#######', '.#.#.#.'] : ['#..#..#', '##.#.##', '#######', '#######', '#######']);
  }
  return c;
}
function posterPortrait(person, looks) {
  const c = posterArt(person, looks);
  c.className = 'portrait posterArt';
  c.setAttribute('aria-hidden', 'true');
  return c;
}

const stoneIcon = (dark, mid, light) => p => {
  p(OUTLINE, 1, 0, 10, 12); p(mid, 2, 1, 8, 10); p(light, 2, 1, 8); p(light, 2, 1, 1, 10); p(dark, 9, 2, 1, 9);
  for (const [x, y, w] of [[4, 3, 2], [7, 3, 1], [4, 5, 1], [6, 5, 2], [4, 7, 3], [4, 9, 1], [6, 9, 2]]) p(dark, x, y, w);
};
const ICONS = {
  people(p) {            // Kopf mit Bandana
    p(OUTLINE, 2, 0, 8, 9); p('#d23b30', 3, 1, 6, 2); p('#f06a5a', 3, 1, 3); p('#d23b30', 9, 2, 3, 1); p('#d23b30', 10, 3, 1, 2);
    p('#f6cfa8', 3, 3, 6, 5); p(OUTLINE, 4, 4, 1, 2); p(OUTLINE, 7, 4, 1, 2); p(OUTLINE, 1, 8, 10, 4); p('#4a8cc0', 2, 9, 8, 3); p('#7ab4e0', 2, 9, 3);
  },
  shop(p) {
    for (let n = 0; n < 6; n++) p(n % 2 ? '#f8f0e0' : '#d9483c', n * 2, 1, 2, 4);
    p('#a82e26', 0, 0, 12); p('#c99d66', 1, 5, 10, 7); p('#5d3a1e', 2, 6, 4, 6); p('#8fd0f0', 7, 6, 3, 3); p('#8a5a30', 7, 10, 4, 1);
  },
  shipyard(p) {          // Hammer
    p('#8c98a8', 2, 0, 8, 4); p('#c4ccd6', 2, 0, 8); p('#c4ccd6', 10, 1, 1, 2); p('#5c6878', 2, 3, 8);
    p('#a8733c', 5, 4, 2, 8); p('#c99458', 5, 4, 1, 8);
  },
  poneglyph: stoneIcon('#33465c', '#5f7a96', '#8ca6c0'),
  redPoneglyph: stoneIcon('#5c1414', '#b0302a', '#e0665a'),
  weapon(p) {            // Schwert
    for (let n = 0; n < 7; n++) { p('#c8d4e0', 10 - n, 1 + n, 2, 1); p('#ffffff', 10 - n, n, 1, 1); }
    p('#e8b83e', 1, 6, 2, 2); p('#e8b83e', 3, 8, 2, 2); p('#e8b83e', 5, 9, 1, 2); p('#7b4a24', 1, 9, 2, 2); p('#7b4a24', 0, 10, 1, 2);
  },
  potion(p) {
    p('#8a5a30', 4, 0, 4, 2); p('#d8eef8', 4, 2, 4, 3); p('#d8eef8', 2, 5, 8, 7); p('#e0405a', 3, 7, 6, 4); p('#ff8a9c', 3, 7, 2, 2); p('#ffffff', 3, 5, 1, 2);
  },
  territory(p) {         // Fahne mit Stern
    p('#d9b98a', 1, 0, 2, 12); p('#d8322a', 3, 1, 8, 6); p('#b32620', 3, 6, 8); p('#ffffff', 6, 2, 2, 4); p('#ffffff', 5, 3, 4, 2);
  },
  wildlife(p) {          // Pfote
    const [c, l] = ['#c98a4a', '#eab478'];
    p(c, 0, 4, 2, 3); p(c, 3, 1, 2, 3); p(c, 7, 1, 2, 3); p(c, 10, 4, 2, 3);
    p(l, 0, 4); p(l, 3, 1); p(l, 7, 1); p(l, 10, 4);
    p(c, 4, 5, 4, 2); p(c, 3, 6, 6, 4); p(c, 2, 8, 8, 3); p(l, 4, 6, 2, 2);
  },
};
// Pixelbilder aus Textzeilen: jeder Buchstabe steht für eine Farbe
const ICON_INKS = { k: OUTLINE, w: '#ffffff', l: '#c4ccd6', s: '#8c98a8', d: '#4d5666', r: '#d8322a', R: '#8c1f1a', p: '#ff8a7a', o: '#ff8a2a', y: '#ffe07a', g: GOLD, G: GOLD_DARK, b: '#7b4a24', B: '#a8733c', t: '#c99458',
  c: '#5fd8f0', C: '#1f86a8', v: '#8a3fd0', V: '#d0a0ff', n: '#2c2c40', N: '#7a7ba6', e: '#3fae5a', E: '#a0f0b0', f: '#f6cfa8', F: '#d9a67c', a: '#f1dfb4', A: '#c9a468' };
const drawnIcon = (...rows) => p => rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') p(ICON_INKS[row[x]], x, y); });
Object.assign(ICONS, {
  // Züge im Kampf
  cannons: drawnIcon('............', '........kk..', '.....kkkddk.', '...kkdssddky', '..kddsssddko', '.kddssddkkoy', '.kdddddkk.o.', '.kkkkkkb....', '..kbgbkbk...', '..kgkgkbbk..', '..kbgbk.kk..', '...kkk......'),
  board: drawnIcon('w..........w', 'lw........wl', '.lw......wl.', '..lw....wl..', '...lw..wl...', '....lwwl....', '.g...ll...g.', '.gg.wlwl.gg.', '..gwl..wlg..', '..bgg..ggb..', '.bb.gggg.bb.', 'bb........bb'),
  cover: drawnIcon('.kkkkkkkkkk.', 'kttBttttBttk', 'kBBBBBBBBBBk', 'kttBtggtBttk', 'kBBBgyygBBBk', 'ktttgyygtttk', 'kBBBBggBBBBk', '.ktBttttBtk.', '.kBBBBBBBBk.', '..kttBBttk..', '...kkBBkk...', '.....kk.....'),
  // Besondere Züge
  conqueror: drawnIcon('.....pr.....', '....prk..p..', '.r.prk..pr..', '.prrk..prk..', '..rrr.prk...', '...prrrrr...', '....krrrrp..', '...prk.rk.p.', '..prk..prrrr', '..rk..prk.k.', '.p...prk....', '.....rk.....'),
  armament: drawnIcon('............', '..kkkkkkkk..', '.kNNkNNkNNk.', 'kNwnnwnkwnnk', 'knnnknnknnnk', 'knnnnnnnnnnk', 'kkkkkkkknnnk', 'kNwnnnnnknnk', '.knnnnnnnnk.', '..kkkkkkkk..', '...krrrrk...', '...knnnnk...'),
  logia: drawnIcon('.....o......', '.....oo..o..', '..o..ooo....', '..oo.ooyo...', '.ooooyyoo.o.', '.ooyoyyyooo.', 'oooyyywyyoo.', 'ooyywwwyyooo', 'ooyywwwwyoo.', '.ooywwwyyoo.', '..ooyyyyoo..', '...oooooo...'),
  zoan: drawnIcon('.kk......kk.', 'kBBk....kBBk', 'kBpBkkkkBpBk', 'kBBBBBBBBBBk', '.kBBBBBBBBk.', '.kykBBBBkyk.', '.kBykBBkyBk.', '.kBBtkktBBk.', '..ktwttwtk..', '..kkwrrwkk..', '...ktttt k..'.replace(' ', ''), '....kkkk....'),
  paramecia: drawnIcon('....VVVV....', '..VVvvvvVV..', '.VvvVVVVvvV.', '.VvVvvvvVvV.', 'VvVvVVVVvVvV', 'VvVvVwvVvVvV', 'VvVvVvvVvVvV', 'VvVvvVVvvVvV', '.VvVVvvvVvV.', '.VvvvVVVvvV.', '..VVvvvvVV..', '....VVVV....'),
  finisher: drawnIcon('y.........ww', '.y.......wwl', '..y.....wwl.', '.......wwl..', 'y.....wwl..y', '..g..wwl..y.', '..gGwwl.....', '...ggl...y..', '...GgG....y.', '..b..gg.....', '.b....g.....', 'b...........'),
  doctor: drawnIcon('....kkkk....', '....kwwk....', '.kkkkwwkkkk.', 'krrrrrrrrrrk', 'krrrrwwrrrrk', 'krrrrwwrrrrk', 'krrwwwwwwrrk', 'krrwwwwwwrrk', 'krrrrwwrrrrk', 'krrrrwwrrrrk', 'kRRRRRRRRRRk', '.kkkkkkkkkk.'),
  cook: drawnIcon('.......kkkk.', '.kkk..kBttBk', 'kwwk.kBtBBBk', 'kwwwkBBBBBRk', '.kkwwBBBBRRk', '...kBBBRRRk.', '..kBtBBRRkk.', '..kBBBRRkwwk', '..kRRRRkwwwk', '...kkkk.kwwk', '.........kk.', '............'),
  shipwright: drawnIcon('.kkkkkkkkkk.', 'klwllllllllk', 'kwslsssslssk', 'klssssssssdk', 'klskkkkkksdk', 'klsklwsdksdk', 'klskwssdksdk', 'klsklssdksdk', 'klskkkkkksdk', 'klslsssslsdk', 'ksdddddddddk', '.kkkkkkkkkk.'),
  archaeologist: drawnIcon('.....rr.....', '.....rr.....', '...rrrrrr...', '..rr....rr..', '..r..kk..r..', 'rrr.kyyk.rrr', 'rrr.kyyk.rrr', '..r..kk..r..', '..rr....rr..', '...rrrrrr...', '.....rr.....', '.....rr.....'),
  // Eigenheiten der Gegner
  seastone: drawnIcon('.....kk.....', '....kcCk....', '...kcwCCk...', '..kcwcCCCk..', '.kcwccCCdCk.', 'kcwcccCCCdCk', 'kccccCCCCdCk', '.kCcCCCCdCk.', '..kCCCCdCk..', '...kCCdCk...', '....kdCk....', '.....kk.....'),
  // Räume, Erbe, Kaiser
  dojo: drawnIcon('rr........rr', 'krrrrrrrrrrk', '.kkkkkkkkkk.', '..kr....rk..', '.rrrrrrrrrr.', '.kkkkkkkkkk.', '..kr.ww.rk..', '..krwffwrk..', '..kr.wwwrk..', '..krkkkkrk..', '..krwwwwrk..', '.kkkk..kkkk.'),
  sickbay: drawnIcon('............', 'k....rr.....', 'kk...rr.....', 'kb.rrrrrr...', 'kb.rrrrrr...', 'kb...rr.....', 'kbff.rr..kkk', 'kbffwwwwwwwk', 'kbwwccccccck', 'kbbbbbbbbbbk', 'kk........kk', 'k..........k'),
  heir: drawnIcon('.....kk.....', '....kggk....', '.k.kgyygk.k.', '.gkkgyygkkg.', '.gygygygygg.', '.gggrggcggg.', '.GGGGGGGGGG.', '............', '..aaaaaaaa..', '.aAAAaaAAAa.', '..aaaarraaa.', '......rr....'),
  emperor: drawnIcon('............', 'g....gg....g', 'gg..gyyg..gg', 'gyg.gyyg.gyg', 'gyyggyyggyyg', 'gyyyyyyyyyyg', 'gyvyyrryyvyg', 'gggggggggggg', 'GyyyyyyyyyyG', 'GGGGGGGGGGGG', '............', '............'),
});
const SPECIAL_ICONS = { weapon: 'finisher' };       // sonst heißt das Bild wie der Zug
const pictureOf = name => (Object.hasOwn(ICONS, name) ? [icon(name)] : []);      // leer, wenn es noch kein Bild gibt
const moveIcon = id => pictureOf(SPECIAL_ICONS[id] || id)[0] || '';
const titled = (picture, title) => { title.prepend(picture); return title; };
const iconArts = new Map();
function icon(name) {
  if (!iconArts.has(name)) iconArts.set(name, sprite(ICONS[name], 12, 12));
  return copyCanvas(iconArts.get(name), 'icon');
}
