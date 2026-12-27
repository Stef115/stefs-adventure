// ---------- Kleine Porträts der Leute und Symbole für die Inselfenster ----------
const PORTRAIT_W = 16, PORTRAIT_H = 18;
const SKINS = [['#f6cfa8', '#d9a67c'], ['#eab88c', '#c98f63'], ['#c98a5b', '#a56a40'], ['#8f5a38', '#6f4228'], ['#ffdfc4', '#e3b594']];
const HAIRS = [['#2b2430', '#453a4d'], ['#5a3820', '#7d5231'], ['#d9a63a', '#f2cc66'], ['#b8402c', '#dd6848'], ['#e6e9f0', '#ffffff'],
  ['#2f64b0', '#5490dc'], ['#d26c9c', '#f29cc0'], ['#2f8a5a', '#58b680'], ['#7a4bb8', '#a37be0'], ['#d9702a', '#f59a4e']];
const SHIRTS = [['#a83a30', '#c9554a'], ['#2c6a9a', '#4a8cc0'], ['#3c7a48', '#5a9c64'], ['#7a5230', '#9c7048'], ['#5a4a86', '#7a69a8'], ['#c08a2c', '#dcaa4c']];
const OUTLINE = '#1a1420';

const HATS = {
  captain(p) {           // Dreispitz mit Totenkopf
    p(OUTLINE, 1, 3, 14, 3); p(OUTLINE, 3, 1, 10, 3); p(OUTLINE, 5, 0, 6, 1);
    p('#3a2430', 4, 1, 8, 3); p('#5c3a48', 5, 1, 6, 1);
    p('#e8b83e', 2, 4, 12); p('#f8f0e0', 7, 1, 2, 2); p('#f8f0e0', 6, 3, 1); p('#f8f0e0', 9, 3, 1);
  },
  marine(p) {            // weiße Mütze mit blauem Band
    p(OUTLINE, 2, 1, 12, 5); p('#ffffff', 3, 1, 10, 3); p('#ccdaea', 3, 3, 10); p('#2f5fd0', 3, 4, 10); p('#ffe08a', 7, 4, 2); p('#1c2c6a', 3, 5, 10);
  },
  archaeologist(p) {     // Fedora
    p(OUTLINE, 1, 4, 14, 2); p(OUTLINE, 3, 0, 10, 4); p('#9a6a3a', 4, 1, 8, 3); p('#bd8a52', 5, 1, 3, 1);
    p('#4a2c17', 4, 3, 8); p('#9a6a3a', 1, 4, 14); p('#6f4824', 2, 5, 12);
  },
  shipwright(p) {        // Schutzhelm
    p(OUTLINE, 2, 1, 12, 5); p(OUTLINE, 4, 0, 8, 1); p('#f0b820', 3, 2, 10, 3); p('#ffdb62', 4, 1, 5, 2); p('#ffeea0', 7, 1, 2, 4); p('#c08a10', 2, 5, 12);
  },
  doctor(p) {            // weiße Kappe mit rotem Kreuz
    p(OUTLINE, 3, 0, 10, 6); p('#ffffff', 4, 1, 8, 4); p('#d2dce6', 4, 5, 8); p('#e03434', 7, 1, 2, 4); p('#e03434', 6, 2, 4, 2);
  },
  cook(p) {              // Kochmütze
    p(OUTLINE, 2, 0, 12, 4); p(OUTLINE, 3, 3, 10, 3); p('#ffffff', 3, 0, 10, 3); p('#d8dde4', 6, 1, 1, 3); p('#d8dde4', 9, 1, 1, 3);
    p('#ffffff', 4, 3, 8, 2); p('#c4ccd6', 4, 5, 8);
  },
};

const portraitArts = new Map();
function drawPortrait(name, role, captain, marine) {
  const random = seeded(hashText(name));
  const [skin, skinDark] = pickWith(random, SKINS), [hair, hairLight] = pickWith(random, HAIRS), shirt = pickWith(random, SHIRTS);
  const style = Math.floor(random() * 5), extra = random(), eyes = pickWith(random, ['#241a28', '#241a28', '#2a5a9a', '#2f7a4a', '#7a3a1c']);
  const hat = HATS[role] ? role : captain ? (marine ? 'marine' : 'captain') : marine ? 'marine' : null;
  return sprite(p => {
    if (style === 1 || style === 4) { p(OUTLINE, 2, 5, 12, 10); p(hair, 3, 5, 10, 9); }      // lange Haare hinter dem Kopf
    // Schultern
    p(OUTLINE, 1, 14, 14, 4); p(OUTLINE, 3, 13, 10, 1);
    const [cloth, clothLight] = marine ? ['#e6eef8', '#ffffff'] : captain ? ['#8c2430', '#b03a44'] : role === 'doctor' || role === 'cook' ? ['#dfe5ec', '#ffffff'] : shirt;
    p(cloth, 2, 15, 12, 3); p(cloth, 4, 14, 8, 1); p(clothLight, 2, 15, 3, 1);
    if (marine) { p('#2f5fd0', 5, 14, 6, 2); p('#2f5fd0', 7, 16, 2, 2); } else if (captain) p('#e8b83e', 7, 15, 2, 3);
    else p(skinDark, 6, 14, 4, 2);
    // Kopf
    p(OUTLINE, 3, 4, 10, 10); p(OUTLINE, 2, 8, 12, 3);
    p(skin, 4, 4, 8, 9); p(skin, 3, 8, 1, 2); p(skin, 12, 8, 1, 2); p(skinDark, 11, 5, 1, 8); p(skinDark, 5, 12, 7);
    p('#ffffff', 5, 8, 2, 2); p('#ffffff', 9, 8, 2, 2); p(eyes, 6, 8, 1, 2); p(eyes, 9, 8, 1, 2);
    p(hair, 5, 7, 2); p(hair, 9, 7, 2);
    p(skinDark, 8, 10); p('#8a3a34', 7, 11, 3);
    if (extra < .16) { p(hair, 4, 11, 1, 2); p(hair, 11, 11, 1, 2); p(hair, 5, 12, 6, 2); p(hair, 6, 10, 4); }      // Bart
    else if (extra < .3) { p('#b04a40', 10, 7, 1, 4); }                        // Narbe
    else if (extra < .37) { p(OUTLINE, 4, 7, 8); p(OUTLINE, 5, 8, 2, 2); }     // Augenklappe
    // Haare
    p(OUTLINE, 3, 2, 10, 3); p(hair, 4, 3, 8, 3); p(hairLight, 5, 3, 4); p(hair, 4, 6, 1, 2); p(hair, 11, 6, 1, 2);
    if (!hat) {
      if (style === 0) for (const x of [3, 6, 9, 12]) { p(OUTLINE, x - 1, 0, 3, 3); p(hair, x, 1, 1, 3); p(hairLight, x, 1); }      // Stacheln
      if (style === 1) { p(hair, 4, 6, 3); p(hairLight, 4, 4, 2, 2); }
      if (style === 2) { p('#d23b30', 3, 3, 10, 3); p('#f06a5a', 4, 3, 5); p('#d23b30', 13, 5, 2, 1); p('#d23b30', 14, 6, 1, 2); }      // Bandana
      if (style === 3) { p(OUTLINE, 4, 0, 8, 3); p(hair, 5, 1, 6, 3); p(hairLight, 5, 1, 3); }
      if (style === 4) { p(hair, 4, 5, 8, 2); p(hairLight, 5, 4, 5); }
    } else HATS[hat](p);
  }, PORTRAIT_W, PORTRAIT_H);
}
function copyCanvas(art, className) {
  const c = makeCanvas(art.width, art.height);
  c.className = className;
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d').drawImage(art, 0, 0);
  return c;
}
// Dieselbe Person sieht immer gleich aus
function portrait({ name, role }, { captain = false, marine = false } = {}) {
  const id = [name, role, captain, marine].join('|');
  if (!portraitArts.has(id)) portraitArts.set(id, tuned('portraitArt', null, name) || drawPortrait(name, role, captain, marine));
  return copyCanvas(portraitArts.get(id), 'portrait');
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
const iconArts = new Map();
function icon(name) {
  if (!iconArts.has(name)) iconArts.set(name, sprite(ICONS[name], 12, 12));
  return copyCanvas(iconArts.get(name), 'icon');
}
