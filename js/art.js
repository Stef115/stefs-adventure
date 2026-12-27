// ---------- Grafik: alles wird im Browser gezeichnet, 1 Bildpunkt = 1 Pixel, 32 Pixel pro Tile ----------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
// draw bekommt eine Funktion p(farbe, x, y, breite, höhe)
function sprite(draw, w, h) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  draw((color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); });
  return c;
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
  const at = (x, y) => grid[(y % cellsY + cellsY) % cellsY * cellsX + (x % cellsX + cellsX) % cellsX];
  const smooth = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

// ---------- Wasser: ein ruhiger Untergrund je Meer, darüber wandernde Wellenkämme ----------
const WATER_TONES = {
  nw: ['#1d5c9f', '#2264a9', '#286db3', '#2e76bd'],
  ne: ['#1a6cab', '#1f76b5', '#2580bf', '#2b8ac8'],
  sw: ['#25609a', '#2a69a5', '#3072af', '#367bb9'],
  se: ['#177aa3', '#1c85ae', '#2290b8', '#299bc2'],
  grand: ['#143a80', '#17418a', '#1b4994', '#20529f'],
  newWorld: ['#231f63', '#28266e', '#2e2e79', '#353785'],
  calm: ['#a5d3e2', '#acd9e7', '#b4dfec', '#bce4f0'],
  pass: ['#1794a4', '#1c9fae', '#23abb8', '#2cb7c2'],
  tunnel: ['#0a1b3b', '#0c2044', '#0f264e', '#122c58'],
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
const waterTiles = new Map();
function waterTile(kind) {
  if (!waterTiles.has(kind)) {
    const random = seeded(hashText(kind)), big = makeNoise(random, 7, 13), small = makeNoise(random, 28, 60);
    waterTiles.set(kind, sprite(p => {
      for (let y = 0; y < WATER_SIZE; y++)
        for (let x = 0; x < WATER_SIZE; x += 2) {
          const n = big(x / WATER_SIZE * 7, y / WATER_SIZE * 13) * .7 + small(x / WATER_SIZE * 28, y / WATER_SIZE * 60) * .3;
          p(WATER_TONES[kind][Math.max(0, Math.min(3, Math.floor((n - .25) * 8)))], x, y, 2);
        }
    }, WATER_SIZE, WATER_SIZE));
  }
  return waterTiles.get(kind);
}
// Wellenkämme, die in 8 Bildern auftauchen und wieder verschwinden
const CREST_FRAMES = 8;
const crestTiles = Array.from({ length: CREST_FRAMES }, (_, frame) => {
  const random = seeded(77);
  return sprite(p => {
    for (let n = 0; n < 110; n++) {
      const x = 12 + Math.floor(random() * 486), y = 8 + Math.floor(random() * 494), width = 7 + Math.floor(random() * 11), phase = random();
      const life = Math.sin(Math.PI * ((frame / CREST_FRAMES + phase) % 1)), half = Math.round(width / 2 * life);
      for (let dx = -half; dx <= half; dx++) {
        const dy = Math.round(3 * (dx / (width / 2)) ** 2);
        p(`rgba(255, 255, 255, ${(.2 + .4 * life).toFixed(2)})`, x + dx, y + dy);
        if (Math.abs(dx) < half - 1) p('rgba(255, 255, 255, .13)', x + dx, y + dy + 1);
      }
    }
  }, WATER_SIZE, WATER_SIZE);
});
const CREST_ALPHA = { calm: .5, pass: 1, tunnel: .35, grand: .75, newWorld: .7 };

// ---------- Red Line: rauer Fels mit Klippen zum Wasser hin ----------
const ROCK_TONES = ['#8c452a', '#9d5031', '#ad5b38', '#bd6841'];
const rockTile = (() => {
  const random = seeded(5), big = makeNoise(random, 7, 7), small = makeNoise(random, 34, 34);
  return sprite(p => {
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const n = big(x / 256 * 7, y / 256 * 7) * .6 + small(x / 256 * 34, y / 256 * 34) * .4;
        p(ROCK_TONES[Math.max(0, Math.min(3, Math.floor((n - .25) * 8)))], x, y);
      }
    for (let n = 0; n < 26; n++) {          // Risse
      let x = Math.floor(random() * 240), y = Math.floor(random() * 230);
      for (let s = 0; s < 14; s++) { p('#6f3420', x, y); p('#cf7d53', x + 1, y + 1); x += Math.floor(random() * 3) - 1; y++; }
    }
    for (let n = 0; n < 22; n++) mound(p, 12 + Math.floor(random() * 230), 14 + Math.floor(random() * 230), 5 + Math.floor(random() * 6));
  }, 256, 256);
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
const BIOMES = {
  tropical: { sand: ['#f0dca0', '#e4cb88'], cliff: '#b99a5c', ground: ['#3f9a45', '#4fae4d', '#66c158'], side: '#2c7537', plants: ['palm', 'palm', 'bush', 'rock'] },
  forest: { sand: ['#dfcf9f', '#d0be88'], cliff: '#a28b5d', ground: ['#357f40', '#418f47', '#54a152'], side: '#275f33', plants: ['tree', 'tree', 'tree', 'bush', 'rock'] },
  snow: { sand: ['#cfdbe6', '#bccbd9'], cliff: '#8ea3b8', ground: ['#dfeaf3', '#edf4fa', '#ffffff'], side: '#a9bfd2', plants: ['snowPine', 'snowPine', 'rock'] },
  desert: { sand: ['#f2d897', '#e6c67d'], cliff: '#b88f4f', ground: ['#e2b565', '#ebc277', '#f3d08a'], side: '#b98a43', plants: ['cactus', 'rock', 'cactus', 'palm'] },
  autumn: { sand: ['#e2cf9d', '#d3bd86'], cliff: '#a58a5b', ground: ['#a88b3a', '#b99a45', '#c9aa54'], side: '#7d6529', plants: ['autumnTree', 'autumnTree', 'bush', 'rock'] },
  cherry: { sand: ['#f0dfc0', '#e3cea9'], cliff: '#b59c78', ground: ['#5a9f58', '#6bb064', '#80c274'], side: '#417a45', plants: ['cherryTree', 'cherryTree', 'cherryTree', 'rock'] },
  volcano: { sand: ['#6a6270', '#5b5462'], cliff: '#3b3542', ground: ['#4a4350', '#56505c', '#645d6a'], side: '#2f2a36', plants: ['deadTree', 'lava', 'rock', 'deadTree'] },
  mangrove: { sand: ['#e8d8a4', '#dac78d'], cliff: '#ab9563', ground: ['#4c9a63', '#5cac70', '#72bf80'], side: '#367349', plants: ['bigTree', 'bigTree', 'bush'] },
  gold: { sand: ['#ffeaa6', '#f7d980'], cliff: '#c79a3e', ground: ['#e3b13a', '#efc14d', '#f9d368'], side: '#b07f22', plants: ['palm', 'rock', 'palm'] },
  // Eingenommene Inseln: sofort an Rot und Blau zu erkennen
  pirates: { sand: ['#e9a48b', '#db8f76'], cliff: '#9c4b3c', ground: ['#a92c25', '#bf3a30', '#d14d40'], side: '#6f1b18', plants: ['deadTree', 'rock', 'deadTree'] },
  emperor: { sand: ['#cdb6e0', '#b79dd0'], cliff: '#6d5190', ground: ['#5a2a86', '#6b3699', '#7d47ad'], side: '#3a1a5c', plants: ['deadTree', 'rock', 'deadTree'] },
  marines: { sand: ['#e8f1fa', '#d3e1ef'], cliff: '#93aac4', ground: ['#3764dc', '#4577ee', '#5c8dfa'], side: '#2443a3', plants: ['hedge', 'hedge', 'rock'] },
};
const AREA_BIOMES = {
  nw: ['forest', 'snow', 'snow'], ne: ['tropical', 'forest'], sw: ['forest', 'autumn', 'autumn'], se: ['tropical', 'desert', 'tropical'],
  grand: ['tropical', 'desert', 'snow', 'autumn', 'cherry', 'forest'], newWorld: ['volcano', 'cherry', 'snow', 'volcano', 'forest'],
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
    p('#7a5a38', x - 2, y - 9, 4, 10); p('#a27d50', x - 2, y - 9, 1, 10);
    for (const [dx, dy] of [[-4, 0], [-3, -1], [3, -1], [4, 0]]) p('#7a5a38', x + dx, y + dy);
    crown(p, x, y - 13, 6, ['#2c7a4a', '#3f9a5c', '#69bd78']);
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
  snowPine(p, x, y) {
    p('#5a3d25', x, y - 2, 1, 3);
    for (let n = 0; n < 10; n++) {
      const half = Math.round((n % 4) * .8 + n * .22);
      p('#2c6156', x - half, y - 12 + n, half * 2 + 1);
      if (n % 4 < 2) p('#f4faff', x - half, y - 12 + n, half + 1);
    }
  },
  cactus(p, x, y) {
    p('#3f8f4d', x, y - 8, 2, 9); p('#64b066', x, y - 8, 1, 9);
    p('#3f8f4d', x - 3, y - 6, 1, 3); p('#3f8f4d', x - 3, y - 4, 3); p('#3f8f4d', x + 4, y - 7, 1, 3); p('#3f8f4d', x + 2, y - 5, 3);
  },
  deadTree(p, x, y) {
    p('#2a1c1c', x, y - 9, 2, 10);
    for (const [dx, dy] of [[-1, -7], [-2, -8], [-3, -9], [2, -6], [3, -7], [4, -8], [0, -10], [2, -10]]) p('#2a1c1c', x + dx, y + dy);
  },
  lava(p, x, y) {
    p('#7a2416', x - 4, y - 2, 8, 3); p('#f0641e', x - 3, y - 2, 6, 2); p('#ffd05a', x - 1, y - 2, 3);
  },
  bush: (p, x, y) => crown(p, x, y - 1, 2, ['#2b6b35', '#3f8a42', '#6bb35a']),
  rock(p, x, y) {
    p('#6d7683', x - 3, y - 2, 6, 3); p('#8f99a6', x - 2, y - 3, 4, 2); p('#b7c0ca', x - 2, y - 3, 2);
  },
};
function hut(p, x, y, random) {
  const roof = pickWith(random, [['#c4553a', '#96392a'], ['#d9a441', '#a87a2a'], ['#4d7fb0', '#345a82']]);
  p('#efe0c0', x - 4, y - 5, 9, 6); p('#cdb98f', x + 3, y - 5, 2, 6);
  p('#5d3a1e', x - 1, y - 3, 2, 4); p('#3b5f7d', x - 3, y - 3); p('#3b5f7d', x + 2, y - 3);
  for (let n = 0; n < 4; n++) p(n === 3 ? roof[1] : roof[0], x - 2 - n, y - 9 + n, 5 + n * 2);
}
const pickWith = (random, list) => list[Math.floor(random() * list.length)];
const SKULL = ['.#####.', '#######', '#..#..#', '#######', '.##.##.', '..#.#..'];
const GULL = ['##...##', '..#.#..', '...#...'];
function pirateFort(p, x, y) {
  for (let n = -8; n <= 8; n += 2) { p('#4b3020', x + n, y - 7, 2, 8); p('#6d4a30', x + n, y - 7, 1, 8); p('#4b3020', x + n, y - 8); }
  p('#35201a', x - 5, y - 17, 11, 17); p('#57372a', x - 5, y - 17, 4, 17); p('#21130f', x - 7, y - 19, 15, 3);
  for (let n = -7; n <= 7; n += 4) p('#21130f', x + n, y - 21, 2, 2);
  stamp(p, '#f4ecdf', x - 3, y - 14, SKULL);
  p('#140b09', x - 1, y - 5, 3, 6);
}
function emperorFort(p, x, y) {       // dunkle Burg mit goldenen Dächern
  p('#2a1a3c', x - 10, y - 9, 21, 10); p('#3f2a58', x - 10, y - 9, 8, 10);
  for (let n = -10; n <= 9; n += 4) p('#2a1a3c', x + n, y - 11, 2, 2);
  p('#1d1029', x - 5, y - 21, 11, 21); p('#3a2552', x - 5, y - 21, 4, 21);
  p('#e8b83e', x - 6, y - 23, 13, 2); p('#e8b83e', x - 4, y - 25, 9, 2); p('#ffe08a', x - 2, y - 27, 5, 2);
  for (const n of [-10, 7]) { p('#e8b83e', x + n, y - 13, 4, 2); p('#ffe08a', x + n + 1, y - 15, 2, 2); }
  stamp(p, '#ffe08a', x - 3, y - 18, SKULL);
  p('#0e0716', x - 1, y - 5, 3, 6);
}
function marineFort(p, x, y) {
  p('#f7fbff', x - 9, y - 7, 19, 8); p('#b9cbe0', x + 5, y - 7, 5, 8);
  for (let n = -9; n <= 9; n += 4) p('#f7fbff', x + n, y - 9, 2, 2);
  p('#ffffff', x - 4, y - 18, 9, 18); p('#c3d3e6', x + 2, y - 18, 3, 18);
  p('#2443a3', x - 6, y - 20, 13, 3); p('#3f6be0', x - 4, y - 23, 9, 3);
  stamp(p, '#2443a3', x - 3, y - 14, GULL);
  p('#2443a3', x - 1, y - 5, 3, 6);
}

const ISLAND_PAD = 14;                 // Platz um die Tiles für flaches Wasser und hohe Bäume
const islandArts = new Map();
function islandArt(island) {
  const state = island.own ? 'free' : isEmperor(island) ? 'emperor' : isMarine(island) ? 'marines' : island.enemy ? 'pirates' : 'free', dull = isOffRoute(island);
  const id = `${island.name}|${island.x}|${island.y}|${state}|${dull}`;
  if (!islandArts.has(id)) {
    const art = island.kind === 'deep' ? drawDeep() : drawIsland(island, state);
    if (dull) fadeColors(art.land);
    islandArts.set(id, art);
  }
  return islandArts.get(id);
}
function islandBiome(island, random) {
  if (island.kind) return island.kind === 'gate' ? 'mangrove' : 'gold';
  return pickWith(random, AREA_BIOMES[waterKind(island.x, island.y)] || AREA_BIOMES.ne);
}
function drawIsland(island, state) {
  const random = seeded(hashText(island.name)), noise = makeNoise(random, 32, 32), free = islandBiome(island, random);
  const biome = BIOMES[state === 'free' ? free : state], box = islandBox(island), pad = ISLAND_PAD;
  const centers = islandTiles(island).map(([x, y]) => [(x - box.x) * 32 + 16 + pad, (y - box.y) * 32 + 16 + pad]);
  const lines = centers.flatMap(a => centers.filter(b => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 32).map(b => [a, b]));
  const clamp = (v, a, b) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), v));
  const w = box.w * 32 + pad * 2, h = box.h * 32 + pad * 2, radius = island.kind ? 17.5 : 14.5;
  // Abstand zur Küste: positiv = an Land
  const inland = (x, y) => {
    if (centers.length === 4 && x > 30 && x < 62 && y > 30 && y < 62) return 14;
    const d = Math.min(...lines.map(([a, b]) => Math.hypot(x - clamp(x, a[0], b[0]), y - clamp(y, a[1], b[1]))));
    return radius + (noise(x / 6, y / 6) - .5) * 5 - d;
  };
  const height = Array.from({ length: w * h }, (_, n) => inland(n % w, Math.floor(n / w)));
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -99 : height[y * w + x]);
  const beach = state === 'marines' ? 2.5 : 4.5;

  const land = sprite(p => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const e = at(x, y), n = noise(x / 3 + 9, y / 3 + 5);
        if (e <= -7) continue;
        if (e <= 0) { p(e > -3 ? 'rgba(150, 235, 235, .5)' : 'rgba(120, 215, 230, .28)', x, y); continue; }
        if (e > beach && at(x, y + 3) > beach) p(biome.ground[n < .38 ? 0 : n < .7 ? 1 : 2], x, y);
        else if (e > beach) p(biome.side, x, y);
        else p(at(x, y + 2) <= 0 ? biome.cliff : biome.sand[n < .55 ? 0 : 1], x, y);
      }
    // Gebäude und Pflanzen, von hinten nach vorne
    const things = [], far = (x, y, gap) => things.every(t => Math.hypot(t.x - x, (t.y - y) * 1.3) >= gap);
    if (state !== 'free') things.push({ x: centers[0][0] - 2, y: centers[0][1] + 9, draw: { pirates: pirateFort, marines: marineFort, emperor: emperorFort }[state] });
    else if (free !== 'gold' && random() < .65) things.push({ x: centers[0][0] - 3, y: centers[0][1] + 5, draw: hut });
    const wanted = 4 + centers.length * 4;
    for (let tries = 0; things.length < wanted && tries < 160; tries++) {
      const x = Math.floor(random() * w), y = Math.floor(random() * h);
      if (at(x, y) > beach + 1.5 && at(x, y + 2) > beach && far(x, y, things.length && state !== 'free' ? 11 : 9.5)) things.push({ x, y, draw: PLANTS[pickWith(random, biome.plants)] });
    }
    things.sort((a, b) => a.y - b.y);
    for (const { x, y, draw } of things) {
      p('rgba(10, 30, 20, .22)', x - 4, y, 9, 2);
      draw(p, x, y, random);
    }
  }, w, h);
  // Brandung, wird beim Zeichnen langsam ein- und ausgeblendet
  const foam = sprite(p => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const e = at(x, y);
        if (e <= 0 && e > -1.6) p('#ffffff', x, y);
        else if (e < -4 && e > -5 && noise(x / 4, y / 4) > .45) p('rgba(255, 255, 255, .55)', x, y);
      }
  }, w, h);
  return { land, foam };
}
// Merrow Deep: Koralleninsel in einer Luftblase
function drawDeep() {
  const size = 32 + ISLAND_PAD * 2, c = size / 2;
  const land = sprite(p => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - c, y - c);
        if (d < 24) p(d > 22.5 ? '#c9f6ff' : d > 21 ? '#6fc4e8' : 'rgba(60, 150, 200, .55)', x, y);
        if (d < 19 && y > c + 1 + Math.sin(x / 4) * 1.5) p(y < c + 5 ? '#f2dfa6' : '#d8bd7c', x, y);
      }
    for (const [x, h, color, light] of [[17, 11, '#e0507f', '#ff94b4'], [43, 13, '#8a5fd6', '#c09cff'], [38, 8, '#f08a3c', '#ffc07a']]) {
      p(color, x, c + 6 - h, 3, h); p(light, x, c + 6 - h, 1, h);
      p(color, x - 4, c + 3 - h / 2, 4, 2); p(color, x - 4, c - h / 2, 2, 4); p(color, x + 3, c + 1 - h / 2, 4, 2); p(color, x + 5, c - 3 - h / 2, 2, 4);
    }
    // Palast
    p('#fbe9f2', c - 7, c - 5, 14, 11); p('#d9b8cd', c + 3, c - 5, 4, 11);
    for (const x of [-7, -1, 5]) { p('#fbe9f2', c + x, c - 10, 3, 6); p('#3fb3a8', c + x - 1, c - 12, 5, 2); p('#3fb3a8', c + x, c - 14, 3, 2); }
    p('#7a4a6a', c - 1, c, 3, 6);
    p('rgba(255, 255, 255, .75)', c - 14, c - 13, 7, 2); p('rgba(255, 255, 255, .75)', c - 16, c - 11, 2, 6);
  }, size, size);
  return { land, foam: makeCanvas(1, 1) };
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
  for (let n = 0; n < length; n++) {
    const u = n / (length - 1) * 2 - 1;        // -1 = Heck, 1 = Bug
    const top = deck - Math.round(rise * u * u * (u > 0 ? 1.2 : 1)) - (castle && u < -.55 ? castle : 0);
    const bottom = keel - Math.round(Math.abs(u) ** (u > 0 ? 3 : 7) * (keel - deck) * .8);
    for (let y = top; y <= bottom; y++) {
      const d = y - top;
      p(d === 0 ? '#d39a5b' : d === 1 ? '#6a3f1e' : d === 3 ? look.trim : y > bottom - 2 ? '#3d2210' : (d % 3 ? '#8f592d' : '#774722'), x0 + n, y);
    }
  }
}
function drawSailSide(p, look, x, y, w, h, emblem) {
  for (let r = 0; r < h; r++) {
    const bulge = Math.round(Math.sin(Math.PI * (r + .5) / h) * Math.min(4, w / 5));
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
const drawPennant = (p, look, x, y) => { p(look.flag, x + 2, y, 7, 4); p(look.flag, x + 9, y + 1, 2, 2); p('rgba(0, 0, 0, .25)', x + 2, y + 3, 7); };
function drawBowsprit(p, x, y) { for (let n = 0; n < 7; n++) p('#6a3f1e', x + n, y - Math.floor(n / 2), 2); }

const drawShipSide = (look, level) => sprite(p => {
  const o = SHIP_SIDE, t = SHIP_TOP;
  if (level === 0) {
    drawMast(p, o + 14, 5, t + 20);
    drawPennant(p, look, o + 14, 4);
    drawBowsprit(p, o + 27, t + 17);
    drawSailSide(p, look, o + 14, t - 6, 19, 21, true);
    for (let n = 0; n < 11; n++) p(look.sail[1], o + 27, t + 4 + n, Math.floor(n / 2) + 1);      // kleines Vorsegel
    drawHullSide(p, look, { x0: o + 1, length: 30, deck: t + 20, keel: t + 29, rise: 3 });
  } else if (level === 1) {
    drawBowsprit(p, o + 58, t + 14);
    for (const [x, y] of [[18, 5], [41, 1]]) {
      drawMast(p, o + x, y, t + 20);
      drawSailSide(p, look, o + x, y + 5, 14, 8);
      drawSailSide(p, look, o + x, y + 15, 21, t + 15 - y - 15, x === 41);
    }
    drawPennant(p, look, o + 41, 0);
    drawHullSide(p, look, { x0: o + 1, length: 61, deck: t + 19, keel: t + 29, rise: 4, castle: 3 });
    for (let x = 18; x < 50; x += 8) p('#1d0f07', o + x, t + 24, 3, 2);
    p('#ffd76a', o + 6, t + 19, 2, 2); p('#ffd76a', o + 11, t + 20, 2, 2);
  } else {
    drawBowsprit(p, o + 59, t + 41);
    for (const [x, y, w] of [[12, 12, 15], [51, 9, 16], [32, 2, 23]]) {
      drawMast(p, o + x, y, t + 46);
      drawSailSide(p, look, o + x, y + 5, w - 7, 9);
      drawSailSide(p, look, o + x, y + 17, w - 2, 13);
      drawSailSide(p, look, o + x, y + 33, w + 1, t + 41 - y - 33, x === 32);
    }
    drawPennant(p, look, o + 32, 0);
    drawHullSide(p, look, { x0: o, length: 63, deck: t + 46, keel: t + 61, rise: 5, castle: 6 });
    for (let x = 16; x < 54; x += 7) { p('#1d0f07', o + x, t + 52, 4, 3); p('#1d0f07', o + x + 3, t + 56, 3, 2); }
    for (const x of [3, 8, 13]) p('#ffd76a', o + x, t + 43, 3, 3);
  }
}, SHIPS[level].w * 32 + SHIP_SIDE * 2, SHIPS[level].h * 32 + SHIP_TOP);

// Segel von vorne oder hinten: unten leicht ausgeschnitten, von vorne in der Mitte hell, von hinten dunkel
function drawSailFlat(p, look, x, y, w, h, fromBehind, emblem) {
  for (let c = 0; c < w; c++) {
    const u = c / (w - 1) * 2 - 1, cut = Math.round((1 - u * u) * 3), inner = Math.abs(u);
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
  return sprite(p => {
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
    sails.forEach(([width, height], n) => { drawSailFlat(p, look, x, y, width, height, fromBehind, n === sails.length - 1); y += height + 1; });
    drawPennant(p, look, x - 1, Math.max(0, Math.min(mast, top + 5 - total - 6)));
  }, w, h);
};
const shipArts = Object.fromEntries(Object.entries(SHIP_LOOKS).map(([owner, look]) => [owner, SHIPS.map((_, level) => ({
  side: drawShipSide(look, level), up: drawShipFront(look, level, true), down: drawShipFront(look, level, false),
}))]));

// ---------- Am Himmel: Wolkenschatten und Möwen ----------
const cloudShadows = [1, 2, 3].map(seed => {
  const random = seeded(seed * 91), noise = makeNoise(random, 12, 8);
  return sprite(p => {
    for (let y = 0; y < 150; y += 2)
      for (let x = 0; x < 260; x += 2) {
        const d = Math.hypot((x - 130) / 130, (y - 75) / 75);
        if (noise(x / 24, y / 22) * .55 + .45 > d * 1.1) p('#00081c', x, y, 2, 2);
      }
  }, 260, 150);
});
const gullFrames = [['#.....#', '.#...#.', '..###..'], ['.......', '##...##', '..###..'], ['.......', '..###..', '##...##']]
  .map(rows => sprite(p => { stamp(p, '#ffffff', 0, 0, rows); }, 7, 3));
