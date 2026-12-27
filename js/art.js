// ---------- Grafik: alles wird im Browser gezeichnet, 1 Bildpunkt = 1 Pixel, 32 Pixel pro Tile ----------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
// draw bekommt eine Funktion p(farbe, x, y, breite, höhe)
// Mit g malt sie in ein vorhandenes Bild
function sprite(draw, w, h, g = makeCanvas(w, h).getContext('2d')) {
  draw((color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); });
  return g.canvas;
}
// Zeichnet ein Muster aus Textzeilen, jedes # ist ein Pixel
function stamp(p, color, x, y, rows) {
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '#') p(color, x + c, y + r); });
}
// Zufall, der für denselben Text immer gleich ausfällt: eine Insel sieht nach dem Laden genauso aus
function hashText(text) {
  let h = 2166136261;
  for (let n = 0; n < text.length; n++) h = Math.imul(h ^ text.charCodeAt(n), 16777619);
  return h >>> 0;
}
function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// Weiches Rauschen von 0 bis 1, das sich nach cellsX x cellsY Feldern nahtlos wiederholt
function makeNoise(random, cellsX, cellsY) {
  const grid = Array.from({ length: cellsX * cellsY }, random);
  return (x, y) => {                   // läuft für jeden Pixel, deshalb ohne Hilfsfunktionen
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const left = (ix % cellsX + cellsX) % cellsX, right = left + 1 === cellsX ? 0 : left + 1;
    const upper = (iy % cellsY + cellsY) % cellsY * cellsX, lower = upper + cellsX === grid.length ? 0 : upper + cellsX;
    const top = grid[upper + left] + (grid[upper + right] - grid[upper + left]) * fx;
    const bottom = grid[lower + left] + (grid[lower + right] - grid[lower + left]) * fx;
    return top + (bottom - top) * fy;
  };
}

// ---------- Schnelle Bilder: colorAt(x, y) liefert für jeden Pixel eine Farbe als Zahl (siehe ink) oder 0 für durchsichtig ----------
const inks = new Map();
// '#rrggbb', '#rrggbbaa' oder 'rgba(r, g, b, a)' als Zahl für die Bilddaten
function ink(color) {
  let value = inks.get(color);
  if (value === undefined) {
    const parts = color[0] === '#'
      ? [1, 3, 5, 7].map(n => (color.length > n ? parseInt(color.slice(n, n + 2), 16) : 255))
      : color.match(/[\d.]+/g).map((v, n) => (n === 3 ? Math.round(v * 255) : +v));
    const [r, g, b, a = 255] = parts;
    inks.set(color, value = (a << 24 | b << 16 | g << 8 | r) >>> 0);
  }
  return value;
}
function pixelArt(w, h, colorAt) {
  const c = makeCanvas(w, h), g = c.getContext('2d'), image = g.createImageData(w, h), data = new Uint32Array(image.data.buffer);
  for (let y = 0, n = 0; y < h; y++) for (let x = 0; x < w; x++, n++) data[n] = colorAt(x, y);
  g.putImageData(image, 0, 0);
  return c;
}
const mixColor = (a, b, t) => '#' + [1, 3, 5].map(n => Math.round(parseInt(a.slice(n, n + 2), 16) * (1 - t) + parseInt(b.slice(n, n + 2), 16) * t).toString(16).padStart(2, '0')).join('');
// Raster für weiche Übergänge aus wenigen Farben, -.5 bis .5
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16 - .5;

// ---------- Wasser: ein ruhiger Untergrund je Meer, darüber wandernde Wellenkämme ----------
const WATER_TONES = {
  nw: ['#1a57a0', '#1f64ae', '#2672be', '#2f80cc'],
  ne: ['#1666a4', '#1d74b2', '#2683c2', '#3493d0'],
  sw: ['#1f5c98', '#2669a7', '#2e77b6', '#3885c4'],
  se: ['#12709c', '#1a80aa', '#2490b8', '#31a0c6'],
  grand: ['#10337a', '#163f8a', '#1d4b9a', '#2759aa'],
  newWorld: ['#1e1a5a', '#27246c', '#302f7d', '#3b3a8d'],
  calm: ['#a2d1e1', '#acd9e7', '#b6e0ed', '#c2e8f3'],
  pass: ['#128c9e', '#1a9dab', '#25adba', '#35bcc7'],
  tunnel: ['#081733', '#0b1e41', '#0f264e', '#13305e'],
};
function waterKind(x, y) {
  const t = world[key(x, y)];
  if (t === GRAND) return seaAt(x) === 0 ? 'grand' : 'newWorld';
  if (t === CALM_BELT) return 'calm';
  if (t === PASS) return 'pass';
  if (t === TUNNEL) return 'tunnel';
  return t === RED ? null : (y < CY ? 'n' : 's') + (x < CX ? 'w' : 'e');
}
const WATER_SIZE = 512;
// Eine Wasserkachel zu malen dauert länger als ein Bild. Deshalb entsteht sie in Streifen: das Hauptmenü malt nebenbei schon alle vor.
const waterTiles = new Map(), waterWork = new Map();       // fertige Kacheln und angefangene
const WATER_STRIP = 16;              // so viele Zeilen auf einmal
function waterTile(kind) {
  while (!waterTiles.has(kind)) paintWaterStrip(kind);
  return waterTiles.get(kind);
}
function prepareWater(ms = 4) {
  const until = performance.now() + ms, next = Object.keys(WATER_TONES).find(kind => !waterTiles.has(kind));
  while (next && !waterTiles.has(next) && performance.now() < until) paintWaterStrip(next);
}
function paintWaterStrip(kind) {
  if (!waterWork.has(kind)) {
    const random = seeded(hashText(kind)), big = makeNoise(random, 7, 13), small = makeNoise(random, 28, 60), web = makeNoise(random, 14, 26), tones = WATER_TONES[kind];
    // Aus 4 Farben werden 7 Stufen, dazwischen ein feines Raster
    const steps = Array.from({ length: 7 }, (_, n) => ink(n % 2 ? mixColor(tones[n >> 1], tones[(n >> 1) + 1], .5) : tones[n / 2])), light = steps.map((_, n) => steps[Math.min(6, n + 1)]);
    waterWork.set(kind, { canvas: makeCanvas(WATER_SIZE, WATER_SIZE), y: 0, colorAt: (px, y) => {
      const x = px & ~1, n = big(x / WATER_SIZE * 7, y / WATER_SIZE * 13) * .7 + small(x / WATER_SIZE * 28, y / WATER_SIZE * 60) * .3;
      const step = Math.max(0, Math.min(6, Math.round((n - .24) * 13 + dither(x >> 1, y) * .22 - .4)));
      // helle Adern, wie Licht, das sich im Wasser bricht
      return Math.abs(web(x / WATER_SIZE * 14, y / WATER_SIZE * 26) - .5) < .012 && n > .46 ? light[step] : steps[step];
    } });
  }
  const work = waterWork.get(kind), { canvas, y, colorAt } = work;
  canvas.getContext('2d').drawImage(pixelArt(WATER_SIZE, WATER_STRIP, (px, row) => colorAt(px, y + row)), 0, y);
  work.y += WATER_STRIP;
  if (work.y >= WATER_SIZE) { waterTiles.set(kind, canvas); waterWork.delete(kind); }
}
// Wellenkämme, die in 8 Bildern auftauchen und wieder verschwinden
const CREST_FRAMES = 8;
const crestTiles = Array.from({ length: CREST_FRAMES }, (_, frame) => {
  const random = seeded(77);
  return sprite(p => {
    for (let n = 0; n < 120; n++) {
      const x = 14 + Math.floor(random() * 482), y = 8 + Math.floor(random() * 494), width = 6 + Math.floor(random() ** 2 * 16), phase = random();
      const life = Math.sin(Math.PI * ((frame / CREST_FRAMES + phase) % 1)), half = Math.round(width / 2 * life);
      for (let dx = -half; dx <= half; dx++) {
        const dy = Math.round(3 * (dx / (width / 2)) ** 2);
        p(`rgba(255, 255, 255, ${(.2 + .4 * life).toFixed(2)})`, x + dx, y + dy);
        if (Math.abs(dx) < half - 1) p('rgba(255, 255, 255, .15)', x + dx, y + dy + 1, 1, 2);
        if (Math.abs(dx) < half - 2) p('rgba(0, 16, 50, .16)', x + dx, y + dy + 3);      // Schatten unter dem Kamm
      }
    }
  }, WATER_SIZE, WATER_SIZE);
});
const CREST_ALPHA = { calm: .5, pass: 1, tunnel: .35, grand: .75, newWorld: .7 };

// ---------- Red Line: rauer Fels mit Klippen zum Wasser hin ----------
const ROCK_TONES = ['#8c452a', '#9d5031', '#ad5b38', '#bd6841'];
const rockTile = (() => {
  const random = seeded(5), big = makeNoise(random, 7, 7), small = makeNoise(random, 34, 34);
  const tones = ROCK_TONES.map(ink), ground = pixelArt(256, 256, (x, y) => {
    const n = big(x / 256 * 7, y / 256 * 7) * .6 + small(x / 256 * 34, y / 256 * 34) * .4;
    return tones[Math.max(0, Math.min(3, Math.floor((n - .25) * 8)))];
  }), g = ground.getContext('2d');
  sprite(p => {
    for (let n = 0; n < 26; n++) {          // Risse
      let x = Math.floor(random() * 240), y = Math.floor(random() * 230);
      for (let s = 0; s < 14; s++) { p('#6f3420', x, y); p('#cf7d53', x + 1, y + 1); x += Math.floor(random() * 3) - 1; y++; }
    }
    for (let n = 0; n < 22; n++) mound(p, 12 + Math.floor(random() * 230), 14 + Math.floor(random() * 230), 5 + Math.floor(random() * 6));
  }, 256, 256, g);
  return ground;
})();
function mound(p, x, y, size) {
  for (let r = 0; r < size; r++) {
    const half = Math.round(r * .8) + 1;
    p('#d98a5e', x - half, y - size + r, half);
    p('#7c3b24', x, y - size + r, half);
  }
  p('rgba(50, 15, 10, .35)', x - size, y, size * 2, 2);
}
// Rand einer Fels-Tile: open = welche Seiten ans Wasser grenzen
const rockEdges = new Map();
function rockEdge(top, right, bottom, left) {
  const id = [top, right, bottom, left].map(Number).join('');
  if (!rockEdges.has(id)) {
    const random = seeded(hashText(id));
    rockEdges.set(id, sprite(p => {
      for (let n = 0; n < 32; n++) {
        const wobble = () => Math.floor(random() * 3);
        if (bottom) {          // hohe Klippe nach unten
          p('#d98a5e', n, 15 + wobble() % 2, 1, 2);
          p(n % 5 === 0 ? '#5a2a1a' : n % 3 === 0 ? '#74382280' : '#6b3320', n, 17, 1, 13);
          p('rgba(40, 14, 10, .45)', n, 25, 1, 5);
          p('rgba(235, 250, 255, .85)', n, 29 + wobble() % 2, 1, 2);
        }
        if (top) { p('#e09a6c', n, 0, 1, 2 + wobble() % 2); p('rgba(235, 250, 255, .7)', n, 0); }
        if (left) { p('#d98a5e', 0, n, 2 + wobble()); p('rgba(235, 250, 255, .75)', 0, n, 1 + wobble() % 2); }
        if (right) { const w = 3 + wobble(); p('#6b3320', 32 - w, n, w); p('rgba(235, 250, 255, .75)', 31 - wobble() % 2, n, 2); }
      }
    }, 32, 32));
  }
  return rockEdges.get(id);
}

// ---------- Inseln: jede sieht anders aus, abhängig von Name, Gebiet und Besitzer ----------
// marks: besondere Bauten und Orte, siehe LANDMARKS
const BIOMES = {
  tropical: { sand: ['#f0dca0', '#e4cb88'], cliff: '#b99a5c', ground: ['#3f9a45', '#4fae4d', '#66c158'], side: '#2c7537', plants: ['palm', 'palm', 'bush', 'rock'], flowers: ['#ff7f9e', '#ffe27a'], marks: ['village', 'village', 'lighthouse', 'waterfall', 'statues', 'shipwreck', 'palms'] },
  jungle: { sand: ['#e6d199', '#d6be80'], cliff: '#a0854e', ground: ['#23713a', '#2f8541', '#43994a'], side: '#1a542c', plants: ['bigTree', 'palm', 'bigTree', 'bush'], flowers: ['#ff9a3c', '#f05a8c'], marks: ['temple', 'waterfall', 'temple', 'village', 'ruins'] },
  forest: { sand: ['#dfcf9f', '#d0be88'], cliff: '#a28b5d', ground: ['#357f40', '#418f47', '#54a152'], side: '#275f33', plants: ['tree', 'tree', 'pine', 'bush', 'rock'], flowers: ['#ffffff', '#ffe27a'], marks: ['windmill', 'village', 'waterfall', 'lighthouse', 'giantTree', 'village'] },
  meadow: { sand: ['#eadba6', '#dbc98d'], cliff: '#a9935f', ground: ['#6aa845', '#7cb94e', '#93ca5c'], side: '#4b7d33', plants: ['tree', 'bush', 'lavender', 'lavender', 'rock'], flowers: ['#b98af0', '#ffffff', '#ffd45c'], marks: ['windmill', 'windmill', 'village', 'lighthouse', 'statues'] },
  snow: { sand: ['#cfdbe6', '#bccbd9'], cliff: '#8ea3b8', ground: ['#d6e4ef', '#e8f1f8', '#ffffff'], side: '#a3bbd0', plants: ['snowPine', 'snowPine', 'rock', 'ice'], flowers: ['#c3d8ea'], marks: ['igloo', 'snowPeak', 'lighthouse', 'village', 'igloo'] },
  desert: { sand: ['#f2d897', '#e6c67d'], cliff: '#b88f4f', ground: ['#e2b565', '#ebc277', '#f3d08a'], side: '#b98a43', plants: ['cactus', 'rock', 'cactus', 'palm'], flowers: ['#c99a4c'], marks: ['pyramid', 'ruins', 'village', 'pyramid', 'shipwreck'] },
  savanna: { sand: ['#ecd49a', '#dfc383'], cliff: '#ad8a50', ground: ['#b9a445', '#c9b552', '#d9c765'], side: '#8a7530', plants: ['acacia', 'acacia', 'rock', 'bush'], flowers: ['#8a7530', '#efe08a'], marks: ['statues', 'village', 'ruins', 'statues'] },
  autumn: { sand: ['#e2cf9d', '#d3bd86'], cliff: '#a58a5b', ground: ['#a88b3a', '#b99a45', '#c9aa54'], side: '#7d6529', plants: ['autumnTree', 'autumnTree', 'bush', 'rock'], flowers: ['#d9662c', '#a5401f'], marks: ['windmill', 'village', 'shrine', 'ruins', 'giantTree'] },
  cherry: { sand: ['#f0dfc0', '#e3cea9'], cliff: '#b59c78', ground: ['#5a9f58', '#6bb064', '#80c274'], side: '#417a45', plants: ['cherryTree', 'cherryTree', 'cherryTree', 'rock'], flowers: ['#ffc4da', '#ffffff'], marks: ['shrine', 'pagoda', 'waterfall', 'pagoda', 'shrine'] },
  mushroom: { sand: ['#dcd0b8', '#cbbd9f'], cliff: '#8f8069', ground: ['#4d6b52', '#5b7d5d', '#6e9070'], side: '#35503d', plants: ['mushroom', 'mushroom', 'mushroom', 'bush'], flowers: ['#7ff0d8', '#c9a4ff'], marks: ['giantMushroom', 'giantMushroom', 'village', 'ruins'] },
  crystal: { sand: ['#8d86ad', '#7a7399'], cliff: '#4d4670', ground: ['#453f6b', '#524b7d', '#625a90'], side: '#2c2748', plants: ['shard', 'shard', 'rock', 'deadTree'], flowers: ['#7fe6ff', '#d68aff'], marks: ['crystals', 'crystals', 'ruins'] },
  volcano: { sand: ['#6a6270', '#5b5462'], cliff: '#3b3542', ground: ['#4a4350', '#56505c', '#645d6a'], side: '#2f2a36', plants: ['deadTree', 'lava', 'rock', 'deadTree'], flowers: ['#7a2416', '#3b3542'], marks: ['volcano', 'volcano', 'volcano', 'ruins'] },
  mangrove: { sand: ['#e8d8a4', '#dac78d'], cliff: '#ab9563', ground: ['#4c9a63', '#5cac70', '#72bf80'], side: '#367349', plants: ['bush'], flowers: ['#ffd6ff'], marks: [] },
  gold: { sand: ['#ffeaa6', '#f7d980'], cliff: '#c79a3e', ground: ['#e3b13a', '#efc14d', '#f9d368'], side: '#b07f22', plants: ['palm', 'rock', 'palm'], flowers: ['#fffbe0'], marks: ['laughingSkull'] },
  // Eingenommene Inseln: sofort an Rot und Blau zu erkennen
  pirates: { sand: ['#e9a48b', '#db8f76'], cliff: '#9c4b3c', ground: ['#a92c25', '#bf3a30', '#d14d40'], side: '#6f1b18', plants: ['deadTree', 'rock', 'deadTree'], flowers: ['#7a1f1a', '#e8735f'], marks: ['camp', 'cannon', 'camp'] },
  emperor: { sand: ['#cdb6e0', '#b79dd0'], cliff: '#6d5190', ground: ['#5a2a86', '#6b3699', '#7d47ad'], side: '#3a1a5c', plants: ['deadTree', 'rock', 'deadTree'], flowers: ['#a873d6', '#43206a'], marks: ['camp', 'cannon', 'banner'] },
  marines: { sand: ['#e8f1fa', '#d3e1ef'], cliff: '#93aac4', ground: ['#3764dc', '#4577ee', '#5c8dfa'], side: '#2443a3', plants: ['hedge', 'hedge', 'rock'], flowers: ['#9dbcff', '#ffffff'], marks: ['barracks', 'cannon', 'watchtower'] },
};
const AREA_BIOMES = {
  nw: ['forest', 'snow', 'snow', 'snow', 'meadow'], ne: ['tropical', 'forest', 'meadow', 'jungle', 'tropical'], sw: ['forest', 'autumn', 'autumn', 'meadow', 'mushroom'], se: ['tropical', 'desert', 'savanna', 'jungle', 'tropical'],
  grand: ['tropical', 'desert', 'snow', 'autumn', 'cherry', 'forest', 'jungle', 'savanna', 'mushroom'], newWorld: ['volcano', 'cherry', 'snow', 'volcano', 'crystal', 'mushroom', 'jungle'],
};
// Rundes Laub mit Licht von links oben
function crown(p, x, y, r, [dark, mid, light]) {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + 1) continue;
      const l = dx + dy * 1.3;
      p(l < -r * .7 ? light : l > r * .7 ? dark : mid, x + dx, y + dy);
    }
}
const treeWith = colors => (p, x, y, random) => {
  const r = 3 + Math.floor(random() * 2);
  p('#5d3a1e', x - 1, y - 3, 2, 4);
  crown(p, x, y - 3 - r, r, colors);
};
// Jede Pflanze steht mit dem Fuß auf (x, y)
const PLANTS = {
  tree: treeWith(['#1f5a2e', '#2f7a3a', '#4c9a48']),
  autumnTree: treeWith(['#a5401f', '#cc5f25', '#e98a38']),
  cherryTree: treeWith(['#d1709a', '#eb94b8', '#ffc4da']),
  hedge: treeWith(['#1b4f7a', '#2a6d98', '#4a90b8']),
  bigTree(p, x, y) {
    p('#7a5a38', x - 1, y - 5, 3, 6); p('#a27d50', x - 1, y - 5, 1, 6);
    crown(p, x, y - 9, 5, ['#1b5c34', '#2c7a40', '#4f9e50']);
    p('#7cc060', x - 2, y - 13, 2); p('#1b5c34', x + 1, y - 8, 2);
  },
  pine(p, x, y) {
    p('#5a3d25', x, y - 2, 1, 3);
    for (let n = 0; n < 10; n++) {
      const half = Math.round((n % 4) * .8 + n * .22);
      p('#1f5a3a', x - half, y - 12 + n, half * 2 + 1); p('#3d8450', x - half, y - 12 + n, half);
    }
  },
  palm(p, x, y, random) {
    const lean = random() < .5 ? 1 : -1, h = 8 + Math.floor(random() * 3);
    for (let n = 0; n < h; n++) p(n % 2 ? '#8a6336' : '#a87c46', x + Math.round(lean * n * n / 26), y - n, 2);
    const tx = x + Math.round(lean * h * h / 26), ty = y - h;
    for (const [dx, dy] of [[-5, 2], [-4, 0], [-3, -1], [-2, -2], [-1, -1], [0, -2], [1, -1], [2, -2], [3, -2], [4, -1], [5, 0], [6, 2]]) {
      p('#2f8a3c', tx + dx, ty + dy, 1, 2);
      p('#63bb52', tx + dx, ty + dy);
    }
    p('#5a3a1c', tx, ty + 1, 2);
  },
  acacia(p, x, y) {
    p('#6b4a2a', x, y - 7, 1, 8); p('#6b4a2a', x - 2, y - 8, 2); p('#6b4a2a', x + 1, y - 8, 2);
    p('#5d7f2c', x - 6, y - 10, 13, 2); p('#7ea03a', x - 5, y - 11, 10, 2); p('#a3bf52', x - 3, y - 12, 5); p('#a3bf52', x - 5, y - 11, 3);
  },
  lavender(p, x, y) {
    for (let r = 0; r < 3; r++) for (let n = 0; n < 5; n++) { p('#4b7d33', x - 5 + n * 2 + r % 2, y - r * 2); p(n % 2 ? '#a06fe0' : '#c39cf5', x - 5 + n * 2 + r % 2, y - r * 2 - 1); }
  },
  snowPine(p, x, y) {
    p('#5a3d25', x, y - 2, 1, 3);
    for (let n = 0; n < 10; n++) {
      const half = Math.round((n % 4) * .8 + n * .22);
      p('#2c6156', x - half, y - 12 + n, half * 2 + 1);
      if (n % 4 < 2) p('#f4faff', x - half, y - 12 + n, half + 1);
    }
  },
  ice(p, x, y) { shard(p, x, y, 6, ['#ffffff', '#c4e4f6', '#8fbddc']); shard(p, x + 3, y, 3, ['#ffffff', '#c4e4f6', '#8fbddc']); },
  cactus(p, x, y) {
    p('#3f8f4d', x, y - 8, 2, 9); p('#64b066', x, y - 8, 1, 9);
    p('#3f8f4d', x - 3, y - 6, 1, 3); p('#3f8f4d', x - 3, y - 4, 3); p('#3f8f4d', x + 4, y - 7, 1, 3); p('#3f8f4d', x + 2, y - 5, 3);
  },
  deadTree(p, x, y) {
    p('#2a1c1c', x, y - 9, 2, 10);
    for (const [dx, dy] of [[-1, -7], [-2, -8], [-3, -9], [2, -6], [3, -7], [4, -8], [0, -10], [2, -10]]) p('#2a1c1c', x + dx, y + dy);
  },
  lava(p, x, y, random, fx) {
    p('#7a2416', x - 4, y - 2, 8, 3); p('#f0641e', x - 3, y - 2, 6, 2); p('#ffd05a', x - 1, y - 2, 3);
    fx.light(x, y - 1, 26, 'fire');
  },
  mushroom(p, x, y, random, fx) { toadstool(p, x, y, 3 + Math.floor(random() * 2), 4, pickWith(random, MUSHROOM_CAPS), fx); },
  shard(p, x, y, random, fx) {
    const tones = pickWith(random, CRYSTAL_TONES);
    shard(p, x, y, 7 + Math.floor(random() * 3), tones); shard(p, x + 3, y, 4, tones);
    fx.light(x, y - 4, 26, 'magic');
  },
  bush: (p, x, y) => crown(p, x, y - 1, 2, ['#2b6b35', '#3f8a42', '#6bb35a']),
  rock(p, x, y) {
    p('#6d7683', x - 3, y - 2, 6, 3); p('#8f99a6', x - 2, y - 3, 4, 2); p('#b7c0ca', x - 2, y - 3, 2);
  },
};
const MUSHROOM_CAPS = [['#ff8a7a', '#d8483c', '#98281f'], ['#8fe8e0', '#38b3ae', '#1d7a7c'], ['#d9b0ff', '#9a63d8', '#643a9c']];
const CRYSTAL_TONES = [['#dffbff', '#6fd6f2', '#2f83b8'], ['#ffe0ff', '#d17df0', '#7f3fae']];
function shard(p, x, y, h, [light, mid, dark]) {
  for (let r = 0; r < h; r++) { const half = Math.min(2, Math.floor(r / 2)); p(mid, x - half, y - h + r + 1, half * 2 + 1); p(light, x - half, y - h + r + 1); if (half) p(dark, x + half, y - h + r + 1); }
}
function toadstool(p, x, y, r, stem, [light, mid, dark], fx) {
  p('#efe6d2', x - 1, y - stem, 3, stem + 1); p('#c4b796', x + 1, y - stem, 1, stem + 1);
  for (let n = 0; n <= r; n++) {
    const half = Math.round(Math.sqrt(1 - (1 - n / (r + .5)) ** 2) * (r + 1)), top = y - stem - r + n;
    p(mid, x - half, top, half * 2 + 1); p(light, x - half, top, Math.max(1, half >> 1)); p(dark, x + Math.ceil(half * .6), top, Math.max(1, half - Math.ceil(half * .6) + 1));
  }
  p('#fff8e8', x - Math.round(r / 2), y - stem - Math.round(r / 2)); p('#fff8e8', x + 1, y - stem - r + 1); if (r > 5) p('#fff8e8', x + 2, y - stem - 3, 2, 2);
  fx.light(x, y - stem, 14 + r * 4, 'magic');
}
// Quader mit Licht von links, Grundlage vieler Bauten; y ist die Unterkante
function block(p, [light, mid, dark], x, y, w, h) {
  p(mid, x, y - h, w, h); p(light, x, y - h, Math.max(1, Math.floor(w * .25)), h); p(dark, x + w - Math.max(1, Math.floor(w * .3)), y - h, Math.max(1, Math.floor(w * .3)), h);
}
// Fenster und Laternen: nachts leuchten sie (js/atmosphere.js)
function windowAt(p, fx, x, y, w = 1, h = 2) { p('#33566f', x, y, w, h); fx.window(x, y, w, h); }
function hut(p, x, y, random, fx) {
  const roof = pickWith(random, [['#e0705a', '#c4553a', '#96392a'], ['#f0c46a', '#d9a441', '#a87a2a'], ['#78a8d6', '#4d7fb0', '#345a82'], ['#8cc46a', '#5f9a48', '#407032']]);
  block(p, ['#fbf0d8', '#efe0c0', '#cdb98f'], x - 4, y + 1, 9, 6);
  p('#5d3a1e', x - 1, y - 3, 2, 4);
  p('#8d8278', x + 3, y - 11, 2, 4); fx.smoke(x + 4, y - 11);
  for (let n = 0; n < 4; n++) { p(roof[1], x - 2 - n, y - 9 + n, 5 + n * 2); p(roof[0], x - 2 - n, y - 9 + n, 2 + n); if (n === 3) p(roof[2], x - 2 - n, y - 9 + n, 5 + n * 2); }
  windowAt(p, fx, x - 3, y - 4); windowAt(p, fx, x + 2, y - 4);
}
// Berg: läuft nach oben spitz zu, links hell und rechts dunkel
function peak(p, [light, mid, dark], x, y, bottom, top, h, random) {
  let ridge = 0;
  for (let r = 0; r < h; r++) {
    const half = Math.round(top + (bottom - top) * (r / (h - 1)) ** 1.25 + (random() - .5) * 1.4);
    if (r % 3 === 0) ridge = Math.round((random() - .5) * 3);
    p(mid, x - half, y - h + r + 1, half * 2 + 1);
    p(light, x - half, y - h + r + 1, Math.max(1, Math.round(half * .42) + ridge));
    p(dark, x + 1 + ridge, y - h + r + 1, Math.max(1, half - ridge));
    if (r > 4 && r % 5 === 2) p(light, x + 2 + ridge, y - h + r + 1, Math.max(1, Math.round(half * .25)));
  }
}
const STONE = ['#c9cfd6', '#a3abb5', '#757e8a'];

// Bauten: draw zeichnet mit dem Fuß auf (x, y), room = Platz zu den Pflanzen, big = nur auf Inseln ab 2 Tiles
const LANDMARKS = {
  village: { room: 5, draw(p, x, y, random, fx) { hut(p, x, y, random, fx); } },
  lighthouse: { room: 4, draw(p, x, y, random, fx) {
    p('#7d8794', x - 6, y - 1, 13, 3); p('#a3adb8', x - 5, y - 2, 9, 2);
    for (let n = 0; n < 18; n++) {
      const half = n < 6 ? 2 : 3, red = Math.floor(n / 4) % 2;
      block(p, red ? ['#f0705e', '#d8463a', '#9c2c26'] : ['#ffffff', '#efeae0', '#c3c8d0'], x - half, y - 18 + n, half * 2 + 1, 1);
    }
    p('#2b3440', x - 4, y - 20, 9, 2); p('#fff3b0', x - 2, y - 23, 5, 3); p('#2b3440', x, y - 23, 1, 3);
    p('#d8463a', x - 3, y - 24, 7); p('#d8463a', x - 2, y - 25, 5); p('#9c2c26', x, y - 26, 2);
    p('#4a2c17', x - 1, y - 4, 2, 4); windowAt(p, fx, x, y - 9);
    fx.beam(x, y - 22);
  } },
  windmill: { room: 5, draw(p, x, y, random, fx) {
    for (let n = 0; n < 13; n++) block(p, ['#fbf3e2', '#e8dcc2', '#bfae8c'], x - 3 - Math.floor(n / 5), y - 13 + n + 1, 7 + Math.floor(n / 5) * 2, 1);
    p('#8a4a30', x - 3, y - 15, 7, 2); p('#b5653f', x - 2, y - 17, 5, 2); p('#b5653f', x - 1, y - 18, 3);
    p('#5d3a1e', x - 1, y - 3, 3, 4); windowAt(p, fx, x - 3, y - 6);
    fx.mill(x, y - 13);
  } },
  waterfall: { big: true, room: 13, draw(p, x, y, random, fx) {
    peak(p, STONE, x, y, 14, 6, 20, random);
    const [dark, mid, light] = fx.biome.ground;
    for (let n = 0; n < 5; n++) { const half = 5 + n; p(mid, x - half, y - 22 + n, half * 2 + 1); p(light, x - half, y - 22 + n, half); }
    for (let n = -9; n <= 9; n += 3) p(dark, x + n, y - 17, 2, 1 + (n & 1) * 2);
    p('#2f86c4', x - 9, y - 1, 15, 4); p('#5cb4e2', x - 8, y, 12, 2);
    p('#5cb4e2', x - 4, y - 19, 6, 19); p('#a6e0f6', x - 3, y - 19, 2, 18);
    fx.fall(x - 4, y - 19, 6, 18);
  } },
  volcano: { room: 13, draw(p, x, y, random, fx) {
    const big = fx.tiles > 1, h = big ? 24 : 16;
    peak(p, ['#8a7f88', '#5e5560', '#38313c'], x, y + (big ? 2 : 3), big ? 16 : 11, big ? 4 : 3, h, random);
    const top = y + (big ? 2 : 3) - h;
    p('#7a2416', x - 4, top, 9, 2); p('#f0641e', x - 3, top, 7, 2); p('#ffd05a', x - 1, top, 3);
    let lx = x - 1;
    for (let n = 2; n < h - 3; n++) { p('#f0641e', lx, top + n, 2); p(n % 4 ? '#ff9a3c' : '#ffd05a', lx, top + n); if (n % 3 === 0) lx += Math.floor(random() * 3) - 1; }
    fx.smoke(x, top, 'ash'); fx.light(x, top, 60, 'fire'); fx.light(x, top + h / 2, 36, 'fire');
  } },
  snowPeak: { big: true, room: 13, draw(p, x, y, random) {
    peak(p, ['#b9c9da', '#8ea4ba', '#647b94'], x, y + 1, 14, 1, 24, random);
    for (let n = 0; n < 9; n++) { const half = Math.round(n * .75) + 1, drip = (n > 6) ? n % 2 * 2 : 0; p('#ffffff', x - half, y - 23 + n, half); p('#d9e8f5', x, y - 23 + n, half); if (drip) { p('#ffffff', x - 4, y - 23 + n, 2, 3); p('#d9e8f5', x + 2, y - 23 + n, 2, 4); } }
  } },
  igloo: { room: 5, draw(p, x, y, random, fx) {
    for (let n = 0; n < 8; n++) { const half = Math.round(Math.sqrt(1 - (1 - n / 7.5) ** 2) * 7); block(p, ['#ffffff', '#dcebf7', '#a9c4dc'], x - half, y - 6 + n, half * 2 + 1, 1); }
    for (const [dx, dy] of [[-3, -4], [2, -5], [-5, -1], [5, -2], [0, -2]]) p('#a9c4dc', x + dx, y + dy, 2);
    p('#e8f3fb', x - 3, y - 3, 6, 5); p('#23405c', x - 2, y - 2, 4, 4); fx.window(x - 2, y - 2, 4, 4);
  } },
  pyramid: { room: 10, draw(p, x, y) {
    for (let n = 0; n < 15; n++) { p('#f3cf83', x - n * .8 | 0, y - 14 + n, Math.floor(n * .8) + 1); p('#b98a43', x, y - 14 + n, Math.floor(n * .8) + 1); if (n % 3 === 2) { p('#d9b064', x - n * .8 | 0, y - 14 + n, Math.floor(n * .8)); p('#9c7236', x, y - 14 + n, Math.floor(n * .8) + 1); } }
    p('#fff1a8', x - 1, y - 15, 3, 2); p('#3f2a14', x - 5, y - 3, 3, 4);
  } },
  ruins: { room: 7, draw(p, x, y, random) {
    p('#8d8f86', x - 9, y, 19, 2); p('#b9bbb0', x - 9, y, 19);
    for (const [dx, h] of [[-8, 11], [-3, 6], [2, 12], [7, 8]]) { block(p, ['#f1efe2', '#d3d1c2', '#9b9a8e'], x + dx, y, 3, h); p('#efeddf', x + dx - 1, y - h - 1, 5, 2); }
    p('#d3d1c2', x + 1, y - 15, 9, 2); p('#9b9a8e', x + 1, y - 13, 9);
    p('#5f9a48', x - 8, y - 5, 2, 2); p('#5f9a48', x + 3, y - 8, 1, 3); p('#5f9a48', x + 8, y - 2, 2, 2);
  } },
  temple: { room: 10, draw(p, x, y, random, fx) {      // Stufentempel, halb überwachsen
    for (let n = 0; n < 4; n++) block(p, ['#b8bfa8', '#8f9a82', '#626c5a'], x - 11 + n * 3, y + 1 - n * 4, 23 - n * 6, 4);
    p('#d8dcc4', x - 2, y - 14, 5, 15); for (let n = 0; n < 7; n++) p('#8f9a82', x - 2, y - 13 + n * 2, 5);
    block(p, ['#b8bfa8', '#8f9a82', '#626c5a'], x - 4, y - 15, 9, 5); p('#1c2a20', x - 1, y - 18, 3, 3); p('#ffd84a', x, y - 21, 1); fx.window(x - 1, y - 18, 3, 3);
    p('#3f8a42', x - 11, y - 3, 3, 2); p('#3f8a42', x + 6, y - 7, 3, 3); p('#6bb35a', x - 7, y - 8, 3);
  } },
  statues: { room: 6, draw(p, x, y) {                  // Steinköpfe, die aufs Meer schauen
    for (const [dx, h] of [[-6, 11], [2, 14]]) {
      block(p, STONE, x + dx, y + 1, 6, h); p('#757e8a', x + dx - 1, y + 1 - h + 3, 8, 2); p('#4b535e', x + dx + 1, y + 1 - h + 5, 1); p('#4b535e', x + dx + 4, y + 1 - h + 5, 1);
      p('#c9cfd6', x + dx + 2, y + 1 - h + 5, 2, 3); p('#4b535e', x + dx + 1, y + 1 - h + 9, 4); p('#5f9a48', x + dx, y + 1 - h, 3);
    }
  } },
  shipwreck: { room: 9, draw(p, x, y) {
    for (let n = 0; n < 20; n++) { const top = y - 4 - Math.round(((n - 8) / 12) ** 2 * 5); if (n % 5 !== 3) p(n % 4 ? '#7b522c' : '#5d3a1e', x - 10 + n, top, 1, y + 1 - top); p('#a27d50', x - 10 + n, top); }
    p('#4a2c17', x - 2, y - 17, 2, 14); p('#4a2c17', x - 6, y - 13, 10); p('#d9cfb4', x - 5, y - 12, 4, 5); p('#d9cfb4', x + 1, y - 12, 2, 3); p('#2a1a10', x + 3, y - 3, 3, 2);
  } },
  palms: { room: 6, draw(p, x, y, random) { for (const [dx, dy] of [[-6, -2], [4, -3], [-1, 1]]) PLANTS.palm(p, x + dx, y + dy, random); } },
  giantTree: { room: 9, draw(p, x, y, random, fx) {
    const autumn = fx.biome === BIOMES.autumn, tones = autumn ? ['#a5401f', '#cc5f25', '#e98a38'] : ['#1f5a2e', '#2f7a3a', '#4c9a48'];
    p('#6b4a2a', x - 3, y - 11, 6, 12); p('#94703f', x - 3, y - 11, 2, 12); p('#6b4a2a', x - 5, y, 10); p('#3a2415', x, y - 3, 2, 4);
    crown(p, x - 6, y - 14, 5, tones); crown(p, x + 6, y - 14, 5, tones); crown(p, x, y - 18, 8, tones);
    fx.window(x, y - 3, 2, 3);
  } },
  shrine: { room: 6, draw(p, x, y, random, fx) {       // rotes Tor
    for (const dx of [-7, 5]) { p('#d8392c', x + dx, y - 13, 3, 14); p('#ff7a5e', x + dx, y - 13, 1, 14); p('#3a1512', x + dx, y - 1, 3, 2); }
    p('#8c1f1a', x - 11, y - 16, 23, 2); p('#d8392c', x - 10, y - 15, 21, 2); p('#ff7a5e', x - 11, y - 17, 3); p('#ff7a5e', x + 9, y - 17, 3); p('#d8392c', x - 8, y - 10, 17, 2); p('#ffd84a', x - 1, y - 13, 3, 3);
    p('#b7b2a6', x - 2, y - 1, 5, 3);
    for (const dx of [-10, 9]) { p('#8d8f86', x + dx, y - 3, 2, 4); p('#ffe9a8', x + dx, y - 5, 2, 2); fx.window(x + dx, y - 5, 2, 2); }
  } },
  pagoda: { room: 7, draw(p, x, y, random, fx) {
    for (const [n, w] of [[0, 13], [1, 10], [2, 7]]) {
      const base = y + 1 - n * 8;
      block(p, ['#fff3df', '#ecd9b8', '#bfa27a'], x - (w >> 1), base, w, 6); p('#c43a2e', x - (w >> 1), base - 5, 1, 5); p('#c43a2e', x + (w >> 1), base - 5, 1, 5);
      p('#3f7a6e', x - (w >> 1) - 2, base - 7, w + 4, 2); p('#5fa693', x - (w >> 1) - 1, base - 8, w + 1); p('#5fa693', x - (w >> 1) - 3, base - 8, 2); p('#3f7a6e', x + (w >> 1) + 2, base - 8, 2);
      windowAt(p, fx, x - 2, base - 4); windowAt(p, fx, x + 2, base - 4);
    }
    p('#ffd84a', x, y - 27, 1, 5); p('#5d3a1e', x - 1, y - 2, 3, 3);
  } },
  giantMushroom: { room: 8, draw(p, x, y, random, fx) {
    toadstool(p, x + 6, y + 1, 4, 5, pickWith(random, MUSHROOM_CAPS), fx); toadstool(p, x - 2, y, 9, 10, pickWith(random, MUSHROOM_CAPS), fx); p('#5d3a1e', x - 3, y - 2, 2, 3);
  } },
  crystals: { room: 8, draw(p, x, y, random, fx) {
    const [a, b] = CRYSTAL_TONES;
    for (const [dx, h, tones] of [[-6, 10, b], [5, 13, b], [-2, 19, a], [2, 11, a], [8, 6, a]]) for (let w = 0; w < 2; w++) shard(p, x + dx + w, y + 1, h - w * 2, tones);
    fx.light(x, y - 8, 62, 'magic');
  } },
  // Auf eroberten Inseln
  camp: { room: 6, draw(p, x, y, random, fx) {
    for (let n = 0; n < 7; n++) { p('#e8dcc0', x - 6 - (n >> 1), y - 7 + n, (n >> 1) + 1); p('#b3a17c', x - 5, y - 7 + n, (n >> 1) + 1); } p('#3a2415', x - 6, y - 3, 2, 3);
    p('#4a2c17', x + 2, y, 6); p('#ffb52e', x + 3, y - 2, 3, 2); p('#e2501c', x + 3, y - 1, 4); fx.fire(x + 4, y); fx.smoke(x + 5, y - 5);
  } },
  cannon: { room: 5, draw(p, x, y) { p('#6b3f22', x - 4, y - 2, 8, 3); p('#23252c', x - 5, y - 5, 9, 3); p('#555a66', x - 5, y - 5, 9); p('#23252c', x - 7, y - 6, 3, 4); p('#23252c', x - 3, y, 2, 2); p('#23252c', x + 1, y, 2, 2); } },
  banner: { room: 4, draw(p, x, y) { p('#2a1a3c', x, y - 15, 1, 16); p('#e8b83e', x, y - 16); p('#a93fe0', x + 1, y - 14, 5, 8); p('#7a24ab', x + 1, y - 7, 2, 2); p('#7a24ab', x + 4, y - 7, 2, 2); p('#ffe08a', x + 3, y - 12, 1, 3); p('#ffe08a', x + 2, y - 11, 3); } },
  barracks: { room: 7, draw(p, x, y, random, fx) { block(p, ['#ffffff', '#eaf2fb', '#b9cbe0'], x - 8, y + 1, 16, 7); p('#2443a3', x - 9, y - 8, 18, 3); p('#3f6be0', x - 8, y - 9, 14); p('#2443a3', x - 1, y - 3, 3, 4); for (const dx of [-6, -4, 4, 6]) windowAt(p, fx, x + dx, y - 4); } },
  watchtower: { room: 5, draw(p, x, y, random, fx) { p('#c3d3e6', x - 3, y - 12, 1, 13); p('#93aac4', x + 3, y - 12, 1, 13); p('#93aac4', x - 2, y - 7, 5); p('#93aac4', x - 2, y - 2, 5); block(p, ['#ffffff', '#eaf2fb', '#b9cbe0'], x - 4, y - 12, 9, 4); p('#2443a3', x - 5, y - 18, 11, 2); p('#3f6be0', x - 3, y - 20, 7, 2); fx.beam(x, y - 15); } },
  // Last Laugh Island: ein lachender Totenkopf aus Fels mit goldener Krone
  laughingSkull: { room: 10, draw(p, x, y, random, fx) {
    y += 5;
    for (let n = 0; n < 14; n++) { const half = Math.round(Math.sqrt(1 - ((n - 7) / 8) ** 2) * 11); block(p, ['#fffbe8', '#f0e4c0', '#c2ac78'], x - half, y - 18 + n, half * 2 + 1, 1); }
    block(p, ['#fffbe8', '#f0e4c0', '#c2ac78'], x - 7, y + 1, 15, 5);
    for (const dx of [-7, 3]) { p('#3a2410', x + dx, y - 13, 5, 4); p('#3a2410', x + dx + 1, y - 14, 3); fx.window(x + dx + 2, y - 12, 2, 2); }      // zugekniffene Augen
    p('#3a2410', x, y - 8, 1, 2); p('#3a2410', x - 7, y - 5, 15, 2); p('#3a2410', x - 5, y - 3, 11, 2); for (let n = -5; n <= 5; n += 3) p('#fffbe8', x + n, y - 5, 2, 2);
    p('#b07f22', x - 8, y - 20, 17, 2); p('#ffd84a', x - 8, y - 22, 17, 3); for (const dx of [-8, -1, 6]) { p('#ffd84a', x + dx, y - 26, 3, 5); p('#fff1a8', x + dx, y - 26, 1, 5); p('#e0405a', x + dx + 1, y - 21); }
    fx.light(x, y - 12, 70, 'warm');
  } },
};
const pickWith = (random, list) => list[Math.floor(random() * list.length)];
const SKULL = ['.#####.', '#######', '#..#..#', '#######', '.##.##.', '..#.#..'];
const GULL = ['##...##', '..#.#..', '...#...'];
function pirateFort(p, x, y, random, fx) {
  for (let n = -8; n <= 8; n += 2) { p('#4b3020', x + n, y - 7, 2, 8); p('#6d4a30', x + n, y - 7, 1, 8); p('#4b3020', x + n, y - 8); }
  p('#35201a', x - 5, y - 17, 11, 17); p('#57372a', x - 5, y - 17, 4, 17); p('#21130f', x - 7, y - 19, 15, 3);
  for (let n = -7; n <= 7; n += 4) p('#21130f', x + n, y - 21, 2, 2);
  stamp(p, '#f4ecdf', x - 3, y - 14, SKULL);
  p('#140b09', x - 1, y - 5, 3, 6);
  for (const dx of [-7, 7]) { p('#5d3a1e', x + dx, y - 10, 1, 3); p('#ffb52e', x + dx, y - 12, 1, 2); fx.window(x + dx, y - 12, 1, 2); }
  fx.window(x - 1, y - 5, 3, 5);
}
function marineFort(p, x, y, random, fx) {
  p('#f7fbff', x - 9, y - 7, 19, 8); p('#b9cbe0', x + 5, y - 7, 5, 8);
  for (let n = -9; n <= 9; n += 4) p('#f7fbff', x + n, y - 9, 2, 2);
  p('#ffffff', x - 4, y - 18, 9, 18); p('#c3d3e6', x + 2, y - 18, 3, 18);
  p('#2443a3', x - 6, y - 20, 13, 3); p('#3f6be0', x - 4, y - 23, 9, 3);
  stamp(p, '#2443a3', x - 3, y - 14, GULL);
  p('#2443a3', x - 1, y - 5, 3, 6);
  windowAt(p, fx, x - 7, y - 4, 2); windowAt(p, fx, x + 6, y - 4, 2); fx.window(x - 3, y - 17, 7, 1);
}
// Jeder Kaiser hat seine eigene Festung, in der Reihenfolge von EMPERORS
const EMPEROR_FORTS = [
  function (p, x, y, random, fx) {      // Marrow Queen Ysolde: Palast aus Knochen mit kaltem Licht
    const bone = ['#ffffff', '#e6dfcf', '#a89d8c'];
    for (const dx of [-11, -8, 8, 11]) for (let n = 0; n < 13; n++) p(n < 4 ? '#ffffff' : '#cfc6b4', x + dx - Math.round(Math.sign(dx) * Math.sin(n / 12 * Math.PI / 2) * -2) - Math.sign(dx) * 2, y - 12 + n, 2);
    block(p, bone, x - 7, y + 1, 15, 11); block(p, bone, x - 4, y - 9, 9, 10);
    for (const [dx, top] of [[-7, 17], [0, 27], [6, 17]]) { p('#ffffff', x + dx, y - top, 1, 5); p('#cfc6b4', x + dx - 1, y - top + 3, 3, 4); }
    stamp(p, '#3a2a55', x - 3, y - 17, SKULL.map(row => row.replace(/[#.]/g, c => (c === '#' ? '.' : '#')).replace(/^#|#$/g, '.')));
    p('#2a1a3c', x - 2, y - 6, 5, 7); p('#2a1a3c', x - 1, y - 8, 3, 2); fx.window(x - 1, y - 6, 3, 6, 'magic');
    for (const dx of [-5, 5]) { p('#2a1a3c', x + dx, y - 7, 1, 3); fx.window(x + dx, y - 7, 1, 3, 'magic'); }
  },
  function (p, x, y, random, fx) {      // Gorvan the Tidebreaker: Seefestung unter einer versteinerten Welle
    const sea = ['#6fc3d8', '#2f7fa3', '#184e74'], keep = ['#7f95b5', '#54698c', '#323f5e'];
    for (let n = 0; n < 24; n++) { const a = n / 23, w = Math.round(8 - a * 3); p(sea[1], x + 11 - Math.round(Math.sin(a * 2.6) * 6) - w + 4, y - n, w); p(sea[0], x + 11 - Math.round(Math.sin(a * 2.6) * 6) - w + 4, y - n, 2); }
    for (let n = 0; n < 13; n++) { p('#ffffff', x + 6 - n, y - 25 + Math.round((n / 6) ** 2), 2, 2); p(sea[0], x + 6 - n, y - 23 + Math.round((n / 6) ** 2), 2, 2); }
    block(p, keep, x - 9, y + 1, 16, 10); for (let n = -9; n <= 5; n += 4) p(keep[0], x + n, y - 11, 2, 2);
    block(p, keep, x - 5, y - 8, 8, 9); p('#e8b83e', x - 6, y - 18, 10, 2);
    stamp(p, '#ffe08a', x - 4, y - 15, ['..#..', '.###.', '..#..', '#.#.#', '.###.']);
    p('#101a30', x - 3, y - 5, 4, 6); fx.window(x - 3, y - 5, 4, 5, 'warm'); windowAt(p, fx, x - 7, y - 6, 2); windowAt(p, fx, x + 3, y - 6, 2);
  },
  function (p, x, y, random, fx) {      // Hollow-Eyed Tenzai: Pagode mit tausend Laternen
    for (const [n, w] of [[0, 19], [1, 13], [2, 8]]) {
      const base = y + 1 - n * 8, half = w >> 1;
      block(p, ['#6a4a8a', '#4b2f6b', '#2c1a44'], x - half, base, w, 6);
      p('#8c1f1a', x - half - 2, base - 7, w + 4, 2); p('#d8392c', x - half - 1, base - 8, w + 2); p('#ffd84a', x - half - 3, base - 8, 2); p('#ffd84a', x + half + 2, base - 8, 2);
      for (let dx = -half; dx <= half; dx += 3) { p('#ffb52e', x + dx, base - 5, 1, 2); fx.window(x + dx, base - 5, 1, 2, 'warm'); }
    }
    p('#ffd84a', x, y - 28, 1, 5); p('#140a22', x - 2, y - 4, 4, 5); fx.light(x, y - 12, 72, 'warm');
    for (const [dx, dy] of [[-13, -12], [13, -11], [-12, -3], [12, -2]]) { p('#4b2f6b', x + dx, y + dy, 1, 3 - dy); p('#ff8a3c', x + dx - 1, y + dy - 2, 3, 3); fx.window(x + dx - 1, y + dy - 2, 3, 3, 'warm'); }
  },
  function (p, x, y, random, fx) {      // Ashen King Dragomir: schwarze Türme mit Glut in den Rissen
    const coal = ['#5a4f5c', '#332a38', '#17111c'];
    block(p, coal, x - 11, y + 1, 23, 10); for (let n = -11; n <= 9; n += 4) p(coal[1], x + n, y - 11, 2, 2);
    for (const [dx, w, h] of [[-11, 5, 17], [7, 5, 17], [-4, 9, 24]]) { block(p, coal, x + dx, y + 1, w, h); for (let n = 0; n < 4; n++) p(coal[n % 2], x + dx + (n * (w - 1) / 3 | 0), y - h - n % 2 * 2, 1, 3); }
    for (const [dx, dy, h] of [[-2, -20, 5], [-1, -15, 4], [1, -11, 4], [-9, -12, 5], [9, -9, 6], [5, -5, 4]]) { p('#ff6a1e', x + dx, y + dy, 1, h); p('#ffd05a', x + dx, y + dy + 1); fx.window(x + dx, y + dy, 1, h, 'fire'); }
    p('#0a0610', x - 2, y - 6, 5, 7); p('#ff6a1e', x - 1, y - 3, 3, 4); fx.window(x - 1, y - 4, 3, 5, 'fire');
    fx.light(x, y - 10, 66, 'fire'); fx.smoke(x, y - 24, 'ash');
  },
];
const emperorNumber = island => Math.max(0, EMPERORS.findIndex(e => e.name === piratesAt(island).crew[0].name));

const ISLAND_PAD = 14;                 // Platz um die Tiles für flaches Wasser und hohe Bäume
const SHELF_PAD = 40;                  // so weit reicht das helle Wasser rund um die Küste
const islandArts = new Map();
const islandState = island => (island.own ? 'free' : isEmperor(island) ? 'emperor' : isMarine(island) ? 'marines' : island.enemy ? 'pirates' : 'free');
// Ein Bild der Insel: land, foam (Brandung), shelf (flaches Wasser) und fx (Rauch, Licht und anderes, das sich bewegt; Orte in Pixeln von land)
function islandArt(island) {
  const state = islandState(island), dull = isOffRoute(island);
  const place = `${island.name}|${island.x}|${island.y}|`, id = `${place}${state}|${dull}|${tuned('islandLook', '', island)}`;
  if (!islandArts.has(id)) {
    for (const old of islandArts.keys()) if (old.startsWith(place)) islandArts.delete(old);      // so sieht sie nicht mehr aus
    const art = island.kind === 'deep' ? drawDeep() : drawIsland(island, state);
    if (dull) { fadeColors(art.land); fadeColors(art.shelf); }
    islandArts.set(id, art);
  }
  return islandArts.get(id);
}
function islandBiome(island, random) {
  if (island.kind) return island.kind === 'gate' ? 'mangrove' : 'gold';
  return pickWith(random, AREA_BIOMES[waterKind(island.x, island.y)] || AREA_BIOMES.ne);
}
// Landschaft einer Insel, ohne sie zu malen. Zieht dieselben Zufallszahlen in derselben Reihenfolge wie drawIsland, sonst passt sie nicht zum Bild.
const landscapes = new WeakMap();
function islandLandscape(island) {
  if (!landscapes.has(island)) {
    const random = seeded(hashText(island.name));
    makeNoise(random, 32, 32);
    landscapes.set(island, islandBiome(island, random));
  }
  return landscapes.get(island);
}
// Sammelt alles, was sich auf einer Insel bewegt oder leuchtet
function newEffects(biome, tiles) {
  const list = { smoke: [], windows: [], lights: [], beams: [], mills: [], falls: [], fires: [], wheels: [] };
  return {
    biome, tiles, list,
    smoke: (x, y, kind = 'hut') => list.smoke.push({ x, y, kind }),
    window: (x, y, w, h, color = 'warm') => list.windows.push({ x, y, w, h, color }),
    light: (x, y, r, color) => list.lights.push({ x, y, r, color }),
    beam: (x, y) => { list.beams.push({ x, y }); list.windows.push({ x: x - 2, y: y - 1, w: 5, h: 3, color: 'warm' }); },
    mill: (x, y) => list.mills.push({ x, y }),
    fall: (x, y, w, h) => list.falls.push({ x, y, w, h }),
    fire: (x, y) => { list.fires.push({ x, y }); list.lights.push({ x, y: y - 2, r: 44, color: 'fire' }); },
    wheel: (x, y) => list.wheels.push({ x, y }),
  };
}
// Bubblegrove: mehrere kleine Inseln um eine große, [x, y, radius]
const GATE_ISLETS = [[30, 31, 13], [11, 19, 6.5], [48, 16, 7], [14, 46, 7], [47, 46, 6.5]];
function drawIsland(island, state) {
  const random = seeded(hashText(island.name)), noise = makeNoise(random, 32, 32), free = islandBiome(island, random);
  const biome = state === 'free' || !island.kind ? BIOMES[state === 'free' ? free : state] : { ...BIOMES[state], sand: BIOMES[free].sand, cliff: BIOMES[free].cliff };
  const box = islandBox(island), pad = ISLAND_PAD, gate = island.kind === 'gate';
  const tiles = islandTiles(island).map(([x, y]) => [x - box.x, y - box.y]), centers = tiles.map(([x, y]) => [x * 32 + 16 + pad, y * 32 + 16 + pad]);
  const lines = centers.flatMap(a => centers.filter(b => b[0] >= a[0] && b[1] >= a[1] && b[0] - a[0] + b[1] - a[1] <= 32).map(b => [a, b]));
  // Bilden vier Tiles ein Quadrat, gehört auch die Lücke in ihrer Mitte zum Land
  const has = (x, y) => tiles.some(t => t[0] === x && t[1] === y);
  const squares = tiles.filter(([x, y]) => has(x + 1, y) && has(x, y + 1) && has(x + 1, y + 1)).map(([x, y]) => [x * 32 + 16 + pad, y * 32 + 16 + pad]);
  const w = box.w * 32 + pad * 2, h = box.h * 32 + pad * 2, radius = island.kind ? 17.5 : 14.5;
  // Abstand zur Küste: positiv = an Land
  const inland = (x, y) => {
    const rough = (noise(x / 6, y / 6) - .5) * 5;
    if (gate) return Math.max(...GATE_ISLETS.map(([cx, cy, r]) => r - Math.hypot(x - cx, y - cy))) + rough * .6;
    let d = Infinity;                  // zuerst zum Quadrat, das spart die Wurzeln
    for (const [a, b] of lines) {
      const dx = x < a[0] ? a[0] - x : x > b[0] ? x - b[0] : 0, dy = y < a[1] ? a[1] - y : y > b[1] ? y - b[1] : 0;
      d = Math.min(d, dx * dx + dy * dy);
    }
    d = Math.sqrt(d);
    for (const [sx, sy] of squares) if (x >= sx && x <= sx + 32 && y >= sy && y <= sy + 32) d = Math.min(d, 0);
    return radius + rough - d;
  };
  const height = new Float32Array(w * h);
  for (let y = 0, n = 0; y < h; y++) for (let x = 0; x < w; x++, n++) height[n] = inland(x, y);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -99 : height[y * w + x]);
  const beach = state === 'marines' ? 2.5 : 4.5, hill = 11.5, fx = newEffects(biome, tiles.length);
  const tone = { ground: biome.ground.map(ink), top: ink(mixColor(biome.ground[2], '#ffffff', .14)), side: ink(biome.side), hillSide: ink(mixColor(biome.side, biome.ground[0], .45)), rim: ink(mixColor(biome.ground[2], '#fffbe0', .3)),
    sand: biome.sand.map(ink), wet: ink(mixColor(biome.sand[1], biome.cliff, .5)), cliff: ink(biome.cliff), flowers: (biome.flowers || biome.ground).map(ink), near: ink('rgba(150, 235, 235, .5)'), far: ink('rgba(120, 215, 230, .28)') };
  const speck = seeded(hashText(island.name) + 7), hilly = tiles.length > 1;
  const ground = pixelArt(w, h, (x, y) => {
    const e = at(x, y), n = noise(x / 3 + 9, y / 3 + 5) + dither(x, y) * .12, luck = speck();
    if (e <= -7) return 0;
    if (e <= 0) return e > -3 ? tone.near : tone.far;
    if (e > beach && at(x, y + 3) > beach) {
      if (hilly && e > hill && at(x, y + 3) <= hill) return tone.hillSide;      // kleine Stufe zu einem Hügel in der Mitte
      if (luck < .018) return tone.flowers[Math.floor(luck * 1e4) % tone.flowers.length];
      if (at(x, y - 1) <= beach) return tone.rim;                             // Lichtkante oben
      const step = n < .38 ? 0 : n < .7 ? 1 : 2;
      return hilly && e > hill ? (step === 2 ? tone.top : tone.ground[step + 1]) : tone.ground[step];
    }
    if (e > beach) return tone.side;
    return at(x, y + 2) <= 0 ? tone.cliff : e < 1.6 ? tone.wet : tone.sand[n < .55 ? 0 : 1];
  });
  const land = sprite(p => {
    // Gebäude und Pflanzen, von hinten nach vorne
    let things = [], [cx, cy] = centers[0];
    const far = (x, y, gap) => things.every(t => Math.hypot(t.x - x, (t.y - y) * 1.3) >= gap + (t.room || 0));
    const add = (mark, x, y) => things.push({ x, y, draw: mark.draw, room: mark.room });
    if (gate) things.push({ x: 30, y: 38, draw: bubbleGrove, room: 60 });
    else if (state === 'free') {
      const marks = biome.marks.map(name => LANDMARKS[name]).filter(mark => tiles.length > 1 || !mark.big);
      const big = squares.length && marks.find(mark => mark.big), first = big || (tiles.length > 1 || island.kind || random() < .75 ? pickWith(random, marks) : null);
      if (first) add(first, ...(squares.length ? [squares[0][0] + 16, squares[0][1] + 20] : [cx - 1, cy + 6]));
    } else {
      const fort = { pirates: pirateFort, marines: marineFort, emperor: EMPEROR_FORTS[state === 'emperor' ? emperorNumber(island) : 0] }[state];
      things.push({ x: cx - 2, y: cy + 9, draw: fort, room: 5 });
    }
    // Größere Inseln haben mehr Häuser, die mit 6 Tiles sind richtige Städte
    const city = tiles.length >= 6, second = state === 'free' ? (biome === BIOMES.crystal || biome === BIOMES.volcano ? ['ruins'] : ['village']) : biome.marks;
    for (let n = 0, tries = 0; n < (city ? 9 : tiles.length - 1) && tries < 400 && !island.kind; tries++) {
      const x = Math.floor(random() * w), y = Math.floor(random() * h);
      if (at(x, y) < beach + 5 || at(x, y - 6) < beach || at(x - 6, y) < beach || at(x + 6, y) < beach || !far(x, y, city ? 6.5 : 8)) continue;
      add(LANDMARKS[city && state === 'free' && n === 0 ? 'lighthouse' : city && state === 'free' && n < 4 ? pickWith(random, biome.marks.filter(name => !LANDMARKS[name].big && LANDMARKS[name].room < 8 && name !== 'lighthouse')) || 'village' : pickWith(random, second)], x, y);
      n++;
    }
    const wanted = things.length + 3 + tiles.length * (city ? 3 : 4);
    for (let tries = 0; things.length < wanted && tries < 200 && !gate; tries++) {
      const x = Math.floor(random() * w), y = Math.floor(random() * h);
      if (at(x, y) > beach + 1.5 && at(x, y + 2) > beach && far(x, y, state !== 'free' ? 8 : 7.5)) things.push({ x, y, draw: PLANTS[pickWith(random, biome.plants)] });
    }
    // Steg mit Ruderboot vor bewohnten Inseln
    if (state === 'free' && !island.kind && things.some(t => t.draw === LANDMARKS.village.draw) || island.own || city) {
      const [dx, dy] = centers.reduce((low, c) => (c[1] > low[1] ? c : low)), x = Math.round(dx) + 4;
      let y = Math.round(dy);
      while (at(x, y) > 2) y++;
      p('rgba(0, 20, 40, .3)', x + 3, y + 1, 2, 9);
      for (let n = 0; n < 10; n++) { p(n % 3 === 2 ? '#7b522c' : '#b98a55', x - 1, y - 1 + n, 4); p('#d9ad74', x - 1, y - 1 + n); }
      p('#5d3a1e', x - 2, y + 7, 1, 4); p('#5d3a1e', x + 3, y + 7, 1, 4); p('#ffe08a', x + 3, y + 5, 1, 2); fx.window(x + 3, y + 5, 1, 2);
      p('#5a3418', x - 9, y + 5, 7, 3); p('#a8733c', x - 8, y + 4, 5, 2); p('#5a3418', x - 8, y + 5, 5); p('rgba(255, 255, 255, .5)', x - 9, y + 8, 7);
    }
    things = tuned('islandThings', things, { island, w, h, at, beach, centers });
    things.sort((a, b) => a.y - b.y);
    for (const { x, y, draw, room = 2 } of things) {
      if (!gate) p('rgba(10, 30, 20, .22)', x - 3 - (room >> 1), y, 8 + room, 2);
      draw(p, x, y, random, fx);
    }
  }, w, h);
  // Brandung, wird beim Zeichnen langsam ein- und ausgeblendet. Hinter Bauten und Bäumen ist sie verdeckt.
  const white = ink('#ffffff'), thin = ink('rgba(255, 255, 255, .55)');
  const foam = pixelArt(w, h, (x, y) => {
    const e = at(x, y);
    return e <= 0 && e > -1.6 ? white : e < -4 && e > -5 && noise(x / 4, y / 4) > .45 ? thin : 0;
  });
  const f = foam.getContext('2d'), g = land.getContext('2d');
  f.globalCompositeOperation = 'destination-out';
  f.drawImage(land, 0, 0);
  // Der Boden kommt unter die Bauten
  g.globalCompositeOperation = 'destination-over';
  g.drawImage(ground, 0, 0);
  return { land, foam, shelf: drawShelf(w, h, inland, noise), fx: fx.list };
}
// Flaches Wasser: wird zur Küste hin immer heller
function drawShelf(w, h, inland, noise) {
  const off = SHELF_PAD - ISLAND_PAD, tones = [.07, .14, .22, .31, .4].map(a => ink(`rgba(84, 214, 220, ${a})`));
  return pixelArt(w + off * 2, h + off * 2, (x, y) => {
    const e = inland(x - off, y - off);
    if (e > -6) return e > 0 ? 0 : tones[4];
    const depth = (1 + e / 30) * 5 + (noise(x / 9 + 3, y / 9) - .5) * 1.8 + dither(x, y) * .7;
    return depth < .5 ? 0 : tones[Math.min(4, Math.floor(depth))];
  });
}
// Bubblegrove Archipelago: riesige Mangroven auf Stelzenwurzeln und ein Riesenrad
function bubbleGrove(p, x, y, random, fx) {
  const tree = (tx, ty, h, r, tones) => {
    for (let n = 0; n < h; n++) { p('#8a6a46', tx - 2, ty - n, 4); p('#b8935f', tx - 2, ty - n); if (n % 4 === 0) p('#e8d8a4', tx - 2, ty - n, 4); }
    for (const s of [-1, 1]) for (let n = 0; n < 5; n++) p('#8a6a46', tx + s * (2 + n) - (s < 0 ? 1 : 0), ty - 4 + n + Math.floor(n / 3), 1, 2);
    crown(p, tx - r + 2, ty - h + 1, r - 2, tones); crown(p, tx + r - 2, ty - h + 1, r - 2, tones); crown(p, tx, ty - h - 2, r, tones);
    p('#a8ecc9', tx - 3, ty - h - r + 1, 2);
  };
  const teal = ['#1f7a68', '#35a284', '#6fd0a0'], green = ['#2c7a4a', '#3f9a5c', '#69bd78'];
  tree(11, 22, 10, 5, teal); tree(48, 19, 10, 5, green); tree(24, 40, 18, 8, green);
  tree(13, 49, 9, 5, green); tree(48, 49, 9, 5, teal);
  fx.wheel(39, 27);
  for (const [lx, ly] of [[18, 24], [31, 40], [43, 41], [19, 47]]) { p('#5d3a1e', lx, ly - 4, 1, 5); p('#ffe08a', lx - 1, ly - 6, 3, 2); fx.window(lx - 1, ly - 6, 3, 2); }
  fx.light(30, 28, 80, 'magic');
}
// Merrow Deep: Palast zwischen Korallen in einer Luftblase
function drawDeep() {
  const size = 32 + ISLAND_PAD * 2, c = size / 2, fx = newEffects(BIOMES.gold, 1);
  const land = sprite(p => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - c, y - c);
        if (d < 28) p(d > 26.5 ? '#c9f6ff' : d > 25 ? '#6fc4e8' : y < c - 12 + dither(x, y) * 8 ? 'rgba(96, 196, 232, .6)' : y < c + 2 + dither(x, y) * 8 ? 'rgba(60, 150, 200, .6)' : 'rgba(36, 104, 168, .7)', x, y);
        if (d < 24 && y > c + 6 + Math.sin(x / 4) * 1.5) p(y < c + 9 ? '#fbecc0' : y < c + 14 ? '#f2dfa6' : '#d8bd7c', x, y);
      }
    for (const [x, h, color, light] of [[11, 14, '#e0507f', '#ff94b4'], [48, 16, '#8a5fd6', '#c09cff'], [44, 9, '#f08a3c', '#ffc07a'], [16, 7, '#3fb3a8', '#8cf0e0']]) {
      const y = c + 10;
      p(color, x, y - h, 3, h); p(light, x, y - h, 1, h);
      p(color, x - 4, y - 3 - h / 2, 4, 2); p(color, x - 4, y - 6 - h / 2, 2, 4); p(color, x + 3, y - 5 - h / 2, 4, 2); p(color, x + 5, y - 9 - h / 2, 2, 4);
    }
    // Palast mit Türmen und Muscheldach
    block(p, ['#ffffff', '#fbe9f2', '#d0a8c4'], c - 9, c + 9, 18, 13);
    for (const [dx, top] of [[-10, 10], [-5, 15], [-2, 21], [3, 15], [8, 10]]) {
      block(p, ['#ffffff', '#fbe9f2', '#d0a8c4'], c + dx, c + 2, 4, top - 2);
      p('#2f9a94', c + dx - 1, c + 1 - top, 6, 3); p('#6fdcd0', c + dx, c - 1 - top, 4, 2); p('#ffd84a', c + dx + 1, c - 3 - top, 1, 2);
      windowAt(p, fx, c + dx + 1, c + 5 - top);
    }
    p('#7a4a6a', c - 2, c + 2, 5, 7); p('#ffd84a', c - 3, c + 1, 7); fx.window(c - 1, c + 3, 3, 6);
    p('rgba(255, 255, 255, .8)', c - 17, c - 17, 8, 2); p('rgba(255, 255, 255, .8)', c - 20, c - 15, 3, 3); p('rgba(255, 255, 255, .8)', c - 21, c - 12, 2, 6);
  }, size, size);
  fx.light(c, c, 90, 'magic');
  return { land, foam: makeCanvas(1, 1), shelf: makeCanvas(1, 1), fx: fx.list };
}
// Inseln neben der gewählten Route verlieren fast alle Farbe
function fadeColors(canvas) {
  const g = canvas.getContext('2d'), image = g.getImageData(0, 0, canvas.width, canvas.height), { data } = image;
  for (let n = 0; n < data.length; n += 4) {
    const grey = data[n] * .3 + data[n + 1] * .59 + data[n + 2] * .11;
    for (let c = 0; c < 3; c++) data[n + c] = (data[n + c] * .25 + grey * .75) * .85;
  }
  g.putImageData(image, 0, 0);
}
// Was sich auf Inseln bewegt: Windmühlenflügel und Riesenrad als fertige Bilder, der Rest direkt
function lineOn(p, color, x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= n; s++) p(color, Math.round(x0 + (x1 - x0) * s / n), Math.round(y0 + (y1 - y0) * s / n));
}
const millFrames = Array.from({ length: 8 }, (_, frame) => sprite(p => {
  for (let arm = 0; arm < 4; arm++) {
    const a = (arm + frame / 8) * Math.PI / 2, cos = Math.cos(a), sin = Math.sin(a);
    for (const side of [1, 2]) lineOn(p, side === 1 ? '#ffffff' : '#d3c19b', 11 + cos * 3 - sin * side, 11 + sin * 3 + cos * side, 11 + cos * 10 - sin * side, 11 + sin * 10 + cos * side);
    lineOn(p, '#5d3a1e', 11, 11, 11 + cos * 10, 11 + sin * 10);
  }
  p('#3a2415', 10, 10, 3, 3);
}, 23, 23));
const wheelFrames = Array.from({ length: 6 }, (_, frame) => sprite(p => {
  lineOn(p, '#7a5a8a', 11, 11, 6, 23); lineOn(p, '#7a5a8a', 11, 11, 16, 23);
  for (let n = 0; n < 44; n++) p('#f4e6ff', Math.round(11 + Math.cos(n / 7) * 9), Math.round(11 + Math.sin(n / 7) * 9));
  for (let n = 0; n < 6; n++) {
    const a = (n + frame / 6) * Math.PI / 3, x = 11 + Math.cos(a) * 9, y = 11 + Math.sin(a) * 9;
    lineOn(p, '#c9a4e0', 11, 11, x, y);
    p(['#ff7f9e', '#ffd45c', '#6fd0f0'][n % 3], Math.round(x) - 1, Math.round(y), 3, 3);
  }
}, 23, 25));
// x, y = wo land auf dem Bildschirm liegt
function drawIslandLife(g, fx, x, y, now) {
  for (const f of fx.falls) for (let n = 0; n < f.h; n += 2) {
    const drop = (n + Math.floor(now / 45)) % f.h;
    g.fillStyle = drop % 5 ? 'rgba(255, 255, 255, .75)' : '#d6f4ff';
    g.fillRect(x + f.x + (n * 5) % f.w, y + f.y + drop, 1, 3);
    if (n < f.w * 2) g.fillRect(x + f.x - 2 + (n * 3 + Math.floor(now / 120)) % (f.w + 4), y + f.y + f.h + n % 3, 2, 1);
  }
  for (const m of fx.mills) g.drawImage(millFrames[Math.floor(now / 110) % 8], x + m.x - 11, y + m.y - 11);
  for (const w of fx.wheels) g.drawImage(wheelFrames[Math.floor(now / 320) % 6], x + w.x - 11, y + w.y - 11);
  for (const f of fx.fires) for (let n = 0; n < 3; n++) {
    const h = 3 + Math.floor(Math.abs(Math.sin(now / 90 + n * 2)) * 4);
    g.fillStyle = '#e2501c'; g.fillRect(x + f.x - 2 + n * 2, y + f.y - h, 2, h);
    g.fillStyle = '#ffd05a'; g.fillRect(x + f.x - 2 + n * 2, y + f.y - (h >> 1), 1, h >> 1);
  }
  for (const s of fx.smoke) {
    const ash = s.kind === 'ash', count = ash ? 8 : 4, high = ash ? 46 : 20;
    for (let n = 0; n < count; n++) {
      const age = (now / (ash ? 5200 : 3800) + n / count + s.x * .13) % 1, size = Math.round((ash ? 3 : 1) + age * (ash ? 8 : 3));
      g.fillStyle = ash ? `rgba(${n % 2 ? '74, 66, 78' : '104, 94, 106'}, ${((1 - age) * .7).toFixed(2)})` : `rgba(244, 244, 248, ${((1 - age) * .6).toFixed(2)})`;
      const px = Math.round(x + s.x + age * age * high * .55 + Math.sin(now / 700 + n * 2) * age * 2 - size / 2), py = Math.round(y + s.y - age * high - size / 2);
      g.fillRect(px, py, size, size);
      if (size > 3) { g.fillRect(px - 1, py + 1, 1, size - 2); g.fillRect(px + size, py + 1, 1, size - 2); g.fillRect(px + 1, py - 1, size - 2, 1); }
    }
  }
}

// ---------- Flaggen: wehen in 4 Bildern ----------
const FLAG_W = 22, FLAG_H = 28;
const makeFlag = (color, shade, mark) => Array.from({ length: 4 }, (_, frame) => sprite(p => {
  p('#1a1410', 2, 0, 4, 28); p('#d9b98a', 3, 1, 2, 26); p('#ffe08a', 3, 0, 2, 2);
  const wave = x => Math.round(Math.sin(x / 3 - frame * Math.PI / 2) * 1.3 * x / 14);
  for (let x = 0; x < 15; x++) {
    p('#1a1410', 6 + x, 2 + wave(x), 1, 13);
    p(Math.cos(x / 3 - frame * Math.PI / 2) > .3 ? shade : color, 6 + x, 3 + wave(x), 1, 11);
  }
  p('#1a1410', 21, 3 + wave(15), 1, 11);
  mark((c, x, y, w = 1, h = 1) => { for (let n = 0; n < w; n++) p(c, 6 + x + n, 3 + y + wave(x + n), 1, h); });
}, FLAG_W, FLAG_H));
const FLAGS = {
  pirates: makeFlag('#1c1a20', '#2d2a33', p => stamp(p, '#f4ecdf', 4, 2, SKULL)),
  marines: makeFlag('#ffffff', '#dbe7f5', p => { stamp(p, '#2f5fd0', 4, 3, GULL); p('#2f5fd0', 4, 7, 7, 2); }),
  emperor: makeFlag('#4a1f74', '#371558', p => stamp(p, '#ffd84a', 3, 2, ['#...#...#', '##.###.##', '#########', '#########', '.........', '#########'])),
  own: makeFlag('#d8322a', '#b32620', p => stamp(p, '#ffffff', 4, 2, ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'])),
  open: makeFlag('#ffffff', '#dfe7ee', p => { p('#2f86d6', 5, 2, 5, 7); p('#ffffff', 7, 4, 1, 3); }),
  done: makeFlag('#35b957', '#289647', p => stamp(p, '#ffffff', 3, 2, ['........#', '.......##', '#.....##.', '##...##..', '.##.##...', '..###....', '...#.....'])),
};

// Sprechblase mit Ausrufezeichen für neu angekommene Leute
const makeMark = (main, light, dark, sign) => sprite(p => {
  p('#1a1410', 1, 0, 12, 17); p('#1a1410', 0, 1, 14, 15); p('#1a1410', 5, 17, 4, 2); p('#1a1410', 6, 19, 2);
  p(main, 1, 1, 12, 15); p(light, 1, 1, 12, 2); p(dark, 1, 14, 12, 2); p(main, 6, 16, 2, 2);
  p(sign, 5, 3, 4, 7); p(sign, 6, 10, 2, 1); p(sign, 5, 12, 4, 2);
}, 14, 20);
const newsMark = makeMark('#ffd84a', '#fff1a8', '#e0a020', '#c22a1e');
const alarmMark = makeMark('#d8322a', '#ff7a6a', '#a01c18', '#ffffff');      // eigenes Gebiet wird angegriffen

// ---------- Schiffe: von der Seite, von hinten (fährt nach oben) und von vorne (fährt nach unten) ----------
const SHIP_LOOKS = {
  player: { sail: ['#fffaf0', '#efe3c8', '#d3c19b'], flag: '#d8322a', trim: '#d8a93a', emblem: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'], mark: '#d8322a' },
  pirates: { sail: ['#d9534a', '#b93a33', '#8c2522'], flag: '#17151a', trim: '#3a2020', emblem: SKULL, mark: '#f4ecdf' },
  marines: { sail: ['#e9f6ff', '#bfe0f8', '#8fbce0'], flag: '#ffffff', trim: '#2f5fd0', emblem: GULL, mark: '#2f5fd0' },
};
const SHIP_TOP = 18;                   // so weit ragen Masten über die Tiles hinaus
const SHIP_SIDE = 6;                   // Platz links und rechts
function drawHullSide(p, look, { x0, length, deck, keel, rise, castle }) {
  const [rail, shade, plank, dark, bottomTone] = look.hull || ['#d39a5b', '#6a3f1e', '#8f592d', '#774722', '#3d2210'];
  for (let n = 0; n < length; n++) {
    const u = n / (length - 1) * 2 - 1;        // -1 = Heck, 1 = Bug
    const top = deck - Math.round(rise * u * u * (u > 0 ? 1.2 : 1)) - (castle && u < -.55 ? castle : 0);
    const bottom = keel - Math.round(Math.abs(u) ** (u > 0 ? 3 : 7) * (keel - deck) * .8);
    for (let y = top; y <= bottom; y++) {
      const d = y - top;
      p(d === 0 ? rail : d === 1 ? shade : d === 3 ? look.trim : y > bottom - 2 ? bottomTone : (d % 3 ? plank : dark), x0 + n, y);
    }
  }
}
// air = { wind, beat }: wind 0 = Segel hängen schlaff, 1 = halb, 2 = prall; beat = zwei Bilder zum Flattern
function drawSailSide(p, look, x, y, w, h, emblem, { wind, beat }) {
  for (let r = 0; r < h; r++) {
    const flutter = wind === 2 ? (r > h * .6 && beat ? .8 : 0) : Math.sin(r * .9 + beat * 2.4) * .8;
    const bulge = Math.round(Math.sin(Math.PI * (r + .5) / h) * Math.min(4, w / 5) * [.2, .65, 1.15][wind] + flutter);
    const left = x - Math.floor(w / 2) + Math.round(bulge * .5), right = x + Math.ceil(w / 2) + bulge;
    for (let c = left; c < right; c++) {
      const u = (c - left) / (right - left);
      p(look.sail[u < .2 || r > h - 3 ? 2 : u < .5 ? 1 : 0], c, y + r);
    }
  }
  p('#5d3a1e', x - Math.floor(w / 2) - 1, y - 1, w + 2);
  p('#5d3a1e', x - Math.floor(w / 2) - 1, y + h, w + 2);
  if (emblem) stamp(p, look.mark, x - 1, y + Math.floor((h - look.emblem.length) / 2), look.emblem);
}
const drawMast = (p, x, top, bottom) => { p('#4a2c17', x, top, 2, bottom - top); p('#7b522c', x, top, 1, bottom - top); };
function drawPennant(p, look, x, y, { wind, beat }) {
  for (let n = 0; n < 9; n++) {
    const dy = Math.max(-y, Math.round(Math.sin(n * .7 + beat * Math.PI) * (wind ? .9 : .6)) + (wind ? 0 : n >> 2)), h = n < 7 ? 4 : 2;
    p(look.flag, x + 2 + n, y + dy + (n < 7 ? 0 : 1), 1, h);
    if (n < 7) p('rgba(0, 0, 0, .25)', x + 2 + n, y + dy + 3);
  }
}
// Taue vom Mast zum Deck
const drawRope = (p, x0, y0, x1, y1) => lineOn(p, 'rgba(58, 36, 20, .55)', x0, y0, x1, y1);
function drawBowsprit(p, x, y) { for (let n = 0; n < 7; n++) p('#6a3f1e', x + n, y - Math.floor(n / 2), 2); }

// Jedes Schiffsbild kennt seine anderen Segelstellungen: art.pose(wind, beat). Sie entstehen erst, wenn sie gebraucht werden.
function withPoses(draw) {
  const art = draw({ wind: 2, beat: 0 }), poses = [];
  art.pose = (wind, beat) => (wind === 2 && !beat ? art : poses[wind * 2 + beat] ||= draw({ wind, beat }));
  return art;
}
const drawShipSide = (look, level) => withPoses(air => sprite(p => {
  const o = SHIP_SIDE, t = SHIP_TOP;
  if (level === 0) {
    drawRope(p, o + 14, 8, o + 1, t + 19); drawRope(p, o + 14, 8, o + 31, t + 15);
    drawMast(p, o + 14, 5, t + 20);
    drawPennant(p, look, o + 14, 4, air);
    drawBowsprit(p, o + 27, t + 17);
    drawSailSide(p, look, o + 14, t - 6, 19, 21, true, air);
    for (let n = 0; n < 11; n++) p(look.sail[1], o + 27, t + 4 + n, Math.floor(n / 2) + 1);      // kleines Vorsegel
    drawHullSide(p, look, { x0: o + 1, length: 30, deck: t + 20, keel: t + 29, rise: 3 });
  } else if (level === 1) {
    drawBowsprit(p, o + 58, t + 14);
    drawRope(p, o + 18, 7, o + 1, t + 15); drawRope(p, o + 42, 4, o + 63, t + 12); drawRope(p, o + 41, 4, o + 19, 14);
    for (const [x, y] of [[18, 5], [41, 1]]) {
      drawMast(p, o + x, y, t + 20);
      drawSailSide(p, look, o + x, y + 5, 14, 8, false, air);
      drawSailSide(p, look, o + x, y + 15, 21, t + 15 - y - 15, x === 41, air);
    }
    drawPennant(p, look, o + 41, 0, air);
    drawHullSide(p, look, { x0: o + 1, length: 61, deck: t + 19, keel: t + 29, rise: 4, castle: 3 });
    for (let x = 18; x < 50; x += 8) p('#1d0f07', o + x, t + 24, 3, 2);
    p('#ffd76a', o + 6, t + 19, 2, 2); p('#ffd76a', o + 11, t + 20, 2, 2);
  } else {
    drawBowsprit(p, o + 59, t + 41);
    drawRope(p, o + 12, 14, o, t + 38); drawRope(p, o + 52, 11, o + 65, t + 39); drawRope(p, o + 33, 5, o + 51, 13); drawRope(p, o + 32, 5, o + 13, 16);
    for (const [x, y, w] of [[12, 12, 15], [51, 9, 16], [32, 2, 23]]) {
      drawMast(p, o + x, y, t + 46);
      drawSailSide(p, look, o + x, y + 5, w - 7, 9, false, air);
      drawSailSide(p, look, o + x, y + 17, w - 2, 13, false, air);
      drawSailSide(p, look, o + x, y + 33, w + 1, t + 41 - y - 33, x === 32, air);
    }
    drawPennant(p, look, o + 32, 0, air);
    drawHullSide(p, look, { x0: o, length: 63, deck: t + 46, keel: t + 61, rise: 5, castle: 6 });
    for (let x = 16; x < 54; x += 7) { p('#1d0f07', o + x, t + 52, 4, 3); p('#1d0f07', o + x + 3, t + 56, 3, 2); }
    for (const x of [3, 8, 13]) p('#ffd76a', o + x, t + 43, 3, 3);
  }
  look.extra?.(p, o, t, level);        // Schmuck der Flaggschiffe (js/effects.js) und Trophäen (js/seakings.js)
}, SHIPS[level].w * 32 + SHIP_SIDE * 2, SHIPS[level].h * 32 + SHIP_TOP));

// Segel von vorne oder hinten: unten leicht ausgeschnitten, von vorne in der Mitte hell, von hinten dunkel
function drawSailFlat(p, look, x, y, w, h, fromBehind, emblem, { wind, beat }) {
  for (let c = 0; c < w; c++) {
    const u = c / (w - 1) * 2 - 1, cut = Math.round((1 - u * u) * [.6, 1.8, 3.2][wind] + (wind < 2 || beat ? Math.sin(c * .8 + beat * 2.6) * .7 + .3 : 0)), inner = Math.abs(u);
    const tone = fromBehind ? (inner < .45 ? 2 : 1) : (inner < .55 ? 0 : inner < .85 ? 1 : 2);
    p(look.sail[tone], x - Math.floor(w / 2) + c, y, 1, h - cut);
    p(look.sail[2], x - Math.floor(w / 2) + c, y + h - cut - 2, 1, 2);
  }
  p('#5d3a1e', x - Math.floor(w / 2) - 2, y - 1, w + 4, 2);
  if (emblem && !fromBehind) stamp(p, look.mark, x - 3, y + Math.floor((h - 3 - look.emblem.length) / 2) + 1, look.emblem);
  if (fromBehind) for (const u of [-.5, .5]) p('rgba(70, 45, 20, .35)', x + Math.round(u * w / 2), y + 1, 1, h - 4);
}
const FRONT_SHIPS = [
  { half: 9, hull: 19, sails: [[21, 21]], mast: 3 },
  { half: 11, hull: 21, sails: [[17, 8], [26, 16]], mast: 0 },
  { half: 16, hull: 32, sails: [[17, 10], [28, 14], [36, 17]], mast: 1 },
];
const drawShipFront = (look, level, fromBehind) => {
  const w = SHIPS[level].w * 32 + SHIP_SIDE * 2, h = SHIPS[level].h * 32 + SHIP_TOP;
  return withPoses(air => sprite(p => {
    const { half, hull, sails, mast } = FRONT_SHIPS[level], x = w / 2, bottom = h - 2, top = bottom - hull;
    for (let r = 0; r <= hull; r++) {
      const v = r / hull;
      // von hinten: breites, gerades Heck unten; von vorne: spitzer Bug unten
      const width = Math.round(half * (fromBehind ? (v < .3 ? .72 + v * .93 : v > .92 ? .8 : 1) : v < .35 ? .85 + v * .43 : (1 - ((v - .35) / .65) ** 2.4) * .92 + .08));
      const deck = v < .35;
      for (let c = -width; c < width; c++) {
        const edge = c === -width || c === width - 1, right = c > width * .35;
        p(edge ? '#5a3418' : deck ? (c % 3 ? '#c99d66' : '#ad8350') : r > hull - 2 ? '#3d2210' : r % 3 === 0 ? '#6f4220' : right ? '#7b4a24' : '#935d30', x + c, top + r);
      }
      if (r === Math.ceil(hull * .35)) p(look.trim, x - width, top + r, width * 2, 2);
    }
    if (fromBehind) {
      const y = top + Math.round(hull * .52), step = Math.floor(half * .6);
      for (const c of [-step, 0, step]) { p('#3d2210', x + c - 2, y - 1, 4, 5); p('#ffd76a', x + c - 1, y, 2, 3); }
      p('#3d2210', x - 1, bottom - 5, 2, 6);          // Ruder
    } else {
      p('#e0b04a', x - 1, top + Math.round(hull * .42), 2, 6);          // Galionsfigur
      p('#b98146', x - 1, top + Math.round(hull * .42) + 6, 2, bottom - top - Math.round(hull * .42) - 7);
    }
    drawMast(p, x - 1, mast, top + 6);
    const total = sails.reduce((sum, s) => sum + s[1] + 1, 0);
    let y = top + 5 - total;
    sails.forEach(([width, height], n) => { drawSailFlat(p, look, x, y, width, height, fromBehind, n === sails.length - 1, air); y += height + 1; });
    drawPennant(p, look, x - 1, Math.max(0, Math.min(mast, top + 5 - total - 6)), air);
    look.extraFront?.(p, { x, half, top, bottom, mast }, fromBehind);
  }, w, h));
};
const shipArts = Object.fromEntries(Object.entries(SHIP_LOOKS).map(([owner, look]) => [owner, SHIPS.map((_, level) => ({
  side: drawShipSide(look, level), up: drawShipFront(look, level, true), down: drawShipFront(look, level, false),
}))]));

// ---------- Am Himmel: Wolkenschatten und Möwen ----------
// Ein Bildpunkt wird beim Zeichnen vier Pixel breit
const cloudShadows = [1, 2, 3].map(seed => {
  const random = seeded(seed * 91), noise = makeNoise(random, 26, 15), black = ink('#00081c');
  const puffs = Array.from({ length: 9 }, (_, n) => [40 + n * 22 + random() * 10, 75 + (random() - .5) * 50, 22 + random() * 26]);
  return pixelArt(130, 75, (px, py) => {
    const x = px * 2, y = py * 2;
    let inside = -99;
    for (const [cx, cy, r] of puffs) inside = Math.max(inside, r - Math.sqrt((x - cx) ** 2 + ((y - cy) * 1.25) ** 2));
    inside += (noise(x / 10, y / 10) - .5) * 12;
    return inside > 5 || inside > 0 && dither(px, py) * 5 + 2.5 < inside ? black : 0;      // am Rand löchrig statt hart abgeschnitten
  });
});
const gullFrames = [['#.....#', '.#...#.', '..###..'], ['.......', '##...##', '..###..'], ['.......', '..###..', '##...##']]
  .map(rows => sprite(p => { stamp(p, '#ffffff', 0, 0, rows); }, 7, 3));
