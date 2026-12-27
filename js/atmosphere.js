// ---------- Stimmung: Tag und Nacht, Wetter, Tiere im Wasser und der Himmel hinter Kampf und Hauptmenü ----------
// Alles hier ist reine Zierde. game.skyTime = Spielzeit in ms seit Beginn, daraus folgen Tageszeit und Wetter.
const DAY_MS = 8 * 60e3;             // Dauer eines Tages, etwa zwei Minuten davon sind Nacht
const WEATHER_MS = 80e3;             // so oft wird das Wetter neu ausgelost
const WEATHER_FADE = 7e3;            // so lange zieht es auf und wieder ab
const WEATHER = {                    // Chancen je Gebiet, der Rest ist klar
  ocean: { rain: .16, fog: .1, storm: .05 }, grand: { rain: .18, fog: .1, storm: .12 }, newWorld: { rain: .16, fog: .14, storm: .2 },
};
// Lichtfarbe im Lauf des Tages: [Zeitpunkt von 0 bis 1, rot, grün, blau], die Karte wird damit eingefärbt
const DAYLIGHT = [
  [0, 255, 244, 226], [.05, 255, 255, 255], [.44, 255, 255, 255], [.51, 255, 234, 200], [.565, 250, 188, 156], [.61, 168, 134, 184], [.655, 92, 108, 178],
  [.875, 92, 108, 178], [.92, 160, 138, 190], [.965, 255, 204, 178], [1, 255, 244, 226],
];
const sky = { day: 0, r: 255, g: 255, b: 255, night: 0, rain: 0, fog: 0, storm: 0, flash: 0 };      // aktueller Stand, wird jedes Bild neu berechnet

on('game', g => { if (!Number.isFinite(g.skyTime) || g.skyTime < 0) g.skyTime = DAY_MS * .06; });
on('start', () => { Object.assign(sky, { rain: 0, fog: 0, storm: 0, flash: 0 }); critter = null; critterAt = 0; flashAt = -1e9; });
on('tick', passed => {
  game.skyTime += passed;
  const wanted = weatherNow();
  for (const kind of ['rain', 'fog', 'storm']) {
    const goal = wanted === kind || kind === 'rain' && wanted === 'storm' ? 1 : 0, step = passed / WEATHER_FADE;
    sky[kind] += Math.max(-step, Math.min(step, goal - sky[kind]));
  }
});
function weatherNow() {
  const slot = Math.floor(game.skyTime / WEATHER_MS), here = tileAt(game.ship);
  if (!slot || here === TUNNEL) return 'clear';          // jede Reise beginnt bei gutem Wetter
  const chances = WEATHER[here === GRAND ? (seaAt(game.ship.x) === 0 ? 'grand' : 'newWorld') : 'ocean'];
  let luck = seeded(hashText(game.crew.name) + slot * 7919)();
  return Object.keys(chances).find(kind => (luck -= chances[kind]) < 0) || 'clear';
}
const smoothStep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function updateSky() {
  const day = sky.day = game.skyTime / DAY_MS % 1, n = DAYLIGHT.findIndex(k => k[0] >= day) || 1, from = DAYLIGHT[Math.max(0, n - 1)], to = DAYLIGHT[Math.max(1, n)];
  const t = (day - from[0]) / (to[0] - from[0]), night = sky.night = smoothStep(.575, .655, day) * (1 - smoothStep(.89, .96, day));
  const dull = 1 - (sky.rain * .16 + sky.storm * .2 + sky.fog * .06) * (1 - night * .75);      // nachts macht schlechtes Wetter kaum noch dunkler
  for (const [c, at] of [['r', 1], ['g', 2], ['b', 3]]) sky[c] = Math.round((from[at] + (to[at] - from[at]) * t) * Math.min(1, dull + (c === 'b' ? sky.rain * .05 : 0)));
}
// Fester Zufall für ein Feld (x, y), damit Funken und Sterne ihren Platz behalten
function luckAt(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
// Geht alle Felder im Bild durch und ruft draw(x, y, feldX, feldY) mit einem zufälligen Punkt darin auf
function scatter(size, camX, camY, salt, draw) {
  for (let cy = Math.floor(camY / size); cy * size < camY + canvas.height; cy++)
    for (let cx = Math.floor(camX / size); cx * size < camX + canvas.width; cx++)
      draw(Math.round((cx + luckAt(cx, cy, salt)) * size - camX), Math.round((cy + luckAt(cx, cy, salt + 1)) * size - camY), cx, cy);
}

// ---------- Auf dem Wasser: Sonnenfunkeln, Mond, Sterne und Regentropfen ----------
on('drawWater', (g, camX, camY, now) => {
  updateSky();
  const wet = (x, y) => isWater(Math.floor((x + camX) / TILE), Math.floor((y + camY) / TILE));
  const sun = (1 - sky.night) * (1 - sky.rain) * (1 - sky.fog * .8);
  if (sun > .1) {
    g.fillStyle = sky.day > .47 || sky.day < .03 ? '#ffe9b8' : '#ffffff';
    scatter(92, camX, camY, 1, (x, y, cx, cy) => {
      const beat = now / 1100 + luckAt(cx, cy, 5) * 5, life = beat % 5;
      if (life > 1 || !wet(x, y)) return;
      const jump = Math.floor(beat / 5) * 31, size = life > .25 && life < .75 ? 2 : 1, px = x + jump % 23, py = y + jump % 17;
      g.globalAlpha = Math.sin(life * Math.PI) * .85 * sun;
      g.fillRect(px - size, py, size * 2 + 1, 1);
      g.fillRect(px, py - size, 1, size * 2 + 1);
    });
  }
  if (sky.night > .05 && sky.rain < 1) {
    const clear = sky.night * (1 - sky.rain) * (1 - sky.fog * .7), sx = camX * .25, sy = camY * .25;      // Sterne sind weit weg: sie wandern langsamer
    g.fillStyle = '#ffffff';
    scatter(74, sx, sy, 9, (x, y, cx, cy) => {
      if (!wet(x, y)) return;
      const kind = luckAt(cx, cy, 11), shine = .55 + .45 * Math.sin(now / 700 + kind * 40);
      g.globalAlpha = clear * shine;
      const wobble = Math.round(Math.sin(now / 900 + y * .2) * 1.2);
      g.fillRect(x + wobble, y, 2, kind > .5 ? 2 : 1);
      if (kind > .88) { g.fillRect(x + wobble - 2, y, 6, 1); g.fillRect(x + wobble, y - 1, 2, 3); }
    });
    // Spiegelbild des Monds, von den Wellen in Streifen zerlegt
    const { x: mx, y: my } = moonSpot();
    for (let r = -17; r <= 17; r += 2) {
      const half = Math.sqrt(17.5 ** 2 - r * r), wobble = Math.round(Math.sin(now / 700 + r * .4) * (.8 + Math.max(0, r) * .14));
      if (!wet(mx, my + r)) continue;
      g.globalAlpha = clear * .95;
      g.fillStyle = r % 6 === 1 ? '#dfe6ff' : '#fffdf0';
      g.fillRect(Math.round(mx - half + wobble), my + r, Math.round(half * 2), r > 12 ? 1 : 2);
    }
    g.fillStyle = '#fffbe6';
    for (let n = 0; n < 46; n++) {
      const down = 22 + n * 5, spread = 7 + n * .9, x = Math.round(mx + Math.sin(n * 7.3 + now / 1300) * spread), w = 3 + Math.round(luckAt(n, Math.floor(now / 260 + n * .37), 3) * 9);
      if (!wet(x, my + down)) continue;
      g.globalAlpha = clear * (.8 - n * .016) * (.5 + .5 * luckAt(n, Math.floor(now / 260 + n * .37), 4));
      g.fillRect(x - (w >> 1), my + down, w, 1);
    }
  }
  if (sky.rain > .05 && !calmMotion.matches) {           // Ringe, wo Tropfen aufschlagen
    g.fillStyle = '#e4f4ff';
    scatter(58, camX, camY, 21, (x, y, cx, cy) => {
      const beat = now / 520 + luckAt(cx, cy, 23) * 3, life = beat % 1, turn = Math.floor(beat);
      const px = x + Math.floor(luckAt(cx + turn, cy, 25) * 40), py = y + Math.floor(luckAt(cx, cy + turn, 27) * 40);
      if (!wet(px, py)) return;
      const r = Math.round(1 + life * 4);
      g.globalAlpha = (1 - life) * .7 * sky.rain;
      g.fillRect(px - r, py, 1, 1); g.fillRect(px + r, py, 1, 1); g.fillRect(px - r + 1, py - 1, 2, 1); g.fillRect(px + r - 2, py - 1, 2, 1); g.fillRect(px - r + 2, py + 1, Math.max(1, r * 2 - 3), 1);
      if (life < .3) g.fillRect(px, py - 3, 1, 3);
    });
  }
  g.globalAlpha = 1;
});
const moonSpot = () => ({ x: Math.round(canvas.width * .7), y: Math.round(canvas.height * .3) });

// ---------- Tiere: ab und zu springen Fische oder Delfine, selten taucht ein Wal auf ----------
const animalArt = {
  fish: sprite(p => { p('#c9dcec', 2, 1, 5, 2); p('#8fb0c8', 2, 1, 5); p('#8fb0c8', 0, 0, 1, 2); p('#8fb0c8', 1, 1); p('#8fb0c8', 0, 3); p('#1a2a3c', 6, 1); }, 8, 4),
  dolphin: sprite(p => {
    for (let n = 0; n < 18; n++) {
      const top = 8 - Math.round(Math.sin((n + 1) / 19 * Math.PI) * 5), thick = 1 + Math.round(Math.sin((n + 2) / 20 * Math.PI) * 4);
      p('#54789a', 2 + n, top, 1, thick); p('#86abca', 2 + n, top); if (n > 7) p('#e6f0f6', 2 + n, top + thick - 1, 1, 1);
    }
    p('#3f5f7e', 9, 1, 3, 3); p('#3f5f7e', 8, 0, 2, 2); p('#54789a', 20, 8, 2, 1); p('#3f5f7e', 0, 6, 2, 2); p('#3f5f7e', 1, 9, 2, 3); p('#12202e', 17, 6); p('#3f5f7e', 13, 8, 2, 3);
  }, 23, 13),
  whale: sprite(p => {
    for (let x = -24; x <= 24; x++) {
      const h = Math.round(Math.sqrt(1 - (x / 25) ** 2) * (x > 0 ? 13 : 13 - (x / 25) ** 2 * 5));
      p('#3a536f', 25 + x, 15 - h, 1, h); p('#6d8cab', 25 + x, 15 - h, 1, Math.min(2, h)); if (h > 6) p('#52708f', 25 + x, 17 - h, 1, 2);
    }
    p('#24364b', 38, 9, 2, 2); for (let n = 0; n < 5; n++) p('#a9c0d4', 35 + n * 3, 13, 2);
    p('#3a536f', 8, 3, 5, 5); p('#52708f', 9, 2, 3, 2); p('#24364b', 27, 1, 4);
  }, 51, 16),
  tail: sprite(p => { for (let n = 0; n < 9; n++) { const y = Math.round(3 - Math.sin(n / 8 * Math.PI) * 3 + n * .1), h = 2 + (n > 2 ? 2 : 0); p('#3a536f', 9 - n, y, 1, h); p('#3a536f', 10 + n, y, 1, h); p('#6d8cab', 9 - n, y); p('#6d8cab', 10 + n, y); } p('#3a536f', 7, 4, 6, 9); p('#52708f', 7, 4, 2, 9); }, 20, 13),
};
let critter = null, critterAt = 0;   // { kind, x, y, right, at } in Pixeln der Karte; nächster Versuch
const CRITTER_MS = { fish: 2600, dolphins: 4200, whale: 8200 };
function spawnCritter(camX, camY, now) {
  const x = camX + 80 + Math.random() * (canvas.width - 160), y = camY + 80 + Math.random() * (canvas.height - 160), tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  for (let dy = -2; dy <= 1; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const t = inMap(tx + dx, ty + dy) ? world[key(tx + dx, ty + dy)] : RED;
      if (t !== OCEAN && t !== GRAND || placeAt.has(key(tx + dx, ty + dy))) return;
    }
  if (Math.hypot(tx - game.ship.x, ty - game.ship.y) < 4) return;
  const luck = Math.random();
  critter = { kind: luck < .55 ? 'fish' : luck < .87 ? 'dolphins' : 'whale', x: Math.round(x), y: Math.round(y), right: Math.random() < .5, at: now };
}
function splashAt(g, x, y, age, size) {
  if (age < 0 || age > 1) return;
  g.globalAlpha = 1 - age;
  g.fillStyle = '#f2fbff';
  for (let n = 0; n < 7; n++) {
    const a = (n - 3) / 3;
    g.fillRect(Math.round(x + a * size * (.4 + age)), Math.round(y - Math.sin(Math.min(1, age * 1.3) * Math.PI) * size * (1.3 - Math.abs(a))), 2, 2);
  }
  g.fillRect(Math.round(x - size * (.5 + age * .6)), y, Math.round(size * (1 + age * 1.2)), 1);
  g.globalAlpha = 1;
}
function leap(g, art, x, y, right, age, long, high) {      // ein Sprung von x aus über long Pixel
  const side = right ? 1 : -1;
  splashAt(g, x, y, age * 2.4, 6);
  splashAt(g, x + side * long, y, (age - .85) * 3, 7);
  if (age <= 0 || age >= 1) return;
  g.save();
  g.beginPath(); g.rect(x - long - 40, y - high - 30, long * 2 + 80, high + 30); g.clip();
  g.translate(Math.round(x + side * long * age), Math.round(y + 3 - Math.sin(age * Math.PI) * high));
  g.scale(side, 1);
  g.rotate((age - .5) * 1.7);
  g.drawImage(art, -art.width >> 1, -art.height >> 1);
  g.restore();
}
on('drawMap', (g, camX, camY, now) => {
  if (calmMotion.matches) return;
  if (!critter) {
    if (now > critterAt) { critterAt = now + 2500 + Math.random() * 6000; spawnCritter(camX, camY, now); }
    return;
  }
  const t = (now - critter.at) / CRITTER_MS[critter.kind], x = critter.x - camX, y = critter.y - camY, side = critter.right ? 1 : -1;
  if (t > 1 || t < 0) { critter = null; return; }
  if (critter.kind === 'fish') for (let n = 0; n < 4; n++) leap(g, animalArt.fish, x + side * n * 13 + (n % 2) * 6, y + n * 9 % 14, critter.right, t * 3.4 - n * .6, 20, 13);
  else if (critter.kind === 'dolphins') for (let n = 0; n < 3; n++) for (const again of [0, 1.7]) leap(g, animalArt.dolphin, x + side * (n * 20 + again * 38), y + n * 11 % 17, critter.right, t * 4 - n * .35 - again, 46, 25);
  else {
    const up = Math.min(smoothStep(0, .14, t), 1 - smoothStep(.66, .8, t)), rise = Math.round(up * 14), drift = Math.round(side * t * 26);
    g.fillStyle = 'rgba(6, 22, 52, .3)';
    g.beginPath(); g.ellipse(x + drift, y + 3, 32, 8, 0, 0, Math.PI * 2); g.fill();
    if (rise > 0) {
      g.save();
      g.translate(x + drift, y + 1);
      g.scale(side, 1);
      g.drawImage(animalArt.whale, 0, 0, 51, rise + 1, -25, -rise, 51, rise + 1);
      g.restore();
      g.fillStyle = 'rgba(255, 255, 255, .85)';
      for (let n = -27; n < 27; n += 5) g.fillRect(x + drift + n + Math.floor(now / 200) % 2, y + 1 + Math.abs(n) % 2, 4, 1);
    }
    const blow = (t - .2) / .34;                    // Fontäne
    if (blow > 0 && blow < 1) for (let n = 0; n < 26; n++) {
      const age = (now / 700 + n / 26) % 1, spread = (n % 7 - 3) * age * 3.2;
      g.fillStyle = `rgba(236, 250, 255, ${((1 - age) * .9).toFixed(2)})`;
      g.fillRect(Math.round(x + drift + side * 4 + spread), Math.round(y - 14 - Math.sin(Math.min(1, age * 1.25) * Math.PI * .72) * 24 * Math.min(1, (1 - blow) * 4)), 2, 2);
    }
    const dive = (t - .72) / .26;                   // zum Abschied die Schwanzflosse
    if (dive > 0 && dive < 1) {
      const high = Math.round(Math.sin(dive * Math.PI) * 12);
      if (high > 0) g.drawImage(animalArt.tail, 0, 0, 20, high, x + drift - side * 22 - 10, y + 2 - high, 20, high);
      splashAt(g, x + drift - side * 22, y + 2, (dive - .7) * 3.3, 11);
    }
  }
});

// ---------- Über allem: Nebel, Licht der Tageszeit mit Laternen, Regen und Wetterleuchten ----------
const VEIL_TONE = 125;               // bei dieser Helligkeit stimmt der Schleier genau mit DAYLIGHT überein
const LIGHT_SCALE = 4;               // die Lichtkarte ist viermal gröber als das Bild
const GLOWS = Object.fromEntries(Object.entries({ warm: [255, 188, 104], fire: [255, 124, 52], magic: [120, 200, 255], moon: [150, 150, 120], flash: [210, 220, 255] }).map(([name, [r, g, b]]) =>
  [name, pixelArt(64, 64, (x, y) => {
    const d = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, Math.round(((1 - d) ** 1.3 + dither(x, y) * .1) * 7) / 7);
    return d >= 1 || !a ? 0 : (Math.min(255, Math.round(a * 235)) << 24 | b << 16 | g << 8 | r) >>> 0;
  })]));
const lightMap = makeCanvas(1, 1), lightCtx = lightMap.getContext('2d');
let flashAt = -1e9, flashSpot = 0;   // Wetterleuchten: Beginn und Stelle am Rand
function glow(name, x, y, r, strength) {      // in Pixeln des Bildschirms
  if (x < -r || y < -r || x > canvas.width + r || y > canvas.height + r) return;
  lightCtx.globalAlpha = strength;
  lightCtx.drawImage(GLOWS[name], (x - r) / LIGHT_SCALE, (y - r) / LIGHT_SCALE, r * 2 / LIGHT_SCALE, r * 2 / LIGHT_SCALE);
}
// Lichter einer Insel, einmal vorgezeichnet: glow für die Lichtkarte (LIGHT_SCALE-mal kleiner), windows in voller Größe
const LAMP_COLORS = { warm: '#ffdc86', fire: '#ff9a48', magic: '#b8f0ff' }, GLOW_PAD = 80;
function islandShine({ land, fx }) {
  const glow = makeCanvas(Math.ceil((land.width + GLOW_PAD * 2) / LIGHT_SCALE), Math.ceil((land.height + GLOW_PAD * 2) / LIGHT_SCALE)), g = glow.getContext('2d');
  g.imageSmoothingEnabled = false;
  const spot = (color, x, y, r, strength) => {
    g.globalAlpha = strength;
    g.drawImage(GLOWS[color], (x + GLOW_PAD - r) / LIGHT_SCALE, (y + GLOW_PAD - r) / LIGHT_SCALE, r * 2 / LIGHT_SCALE, r * 2 / LIGHT_SCALE);
  };
  for (const l of fx.lights) spot(l.color, l.x, l.y, l.r, .8);
  for (const l of fx.windows) spot(l.color, l.x + l.w / 2, l.y + l.h / 2, 24 + l.w * 3, .55);
  return { glow, windows: sprite(p => { for (const l of fx.windows) p(LAMP_COLORS[l.color], l.x, l.y, l.w, l.h); }, land.width, land.height) };
}
// Laterne eines Schiffs: am Heck, von vorne und hinten in der Mitte
function lanternSpot(level, view, flip, x, y) {
  const w = SHIPS[level].w * TILE, h = SHIPS[level].h * TILE;
  return view === 'side' ? [x + (flip ? w - 4 : 3), y + h - [15, 18, 25][level]] : [x + w / 2 - 1, y + h - [12, 13, 20][level]];
}
const fogBank = (() => {
  const random = seeded(404), noise = makeNoise(random, 10, 6), fine = makeNoise(random, 30, 16);
  return pixelArt(300, 120, (x, y) => {
    const edge = 1 - Math.hypot((x - 150) / 150, (y - 60) / 60), a = edge * 1.5 + noise(x / 30, y / 20) * .9 - .75 + fine(x / 10, y / 7.5) * .25 + dither(x, y) * .16;
    return a <= 0 ? 0 : (Math.min(5, Math.ceil(a * 5)) * 34 << 24 | 0xf4ece4) >>> 0;
  });
})();
// Nebelbänke in voller Größe, erst beim ersten Nebel gemalt: jedes Bild neu zu vergrößern kostet dreimal so viel
const fogBanks = [];
const fogBankAt = n => fogBanks[n] ||= (() => {
  const c = makeCanvas(900 + n % 3 * 220, 330 + n % 2 * 90), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(fogBank, 0, 0, c.width, c.height);
  return c;
})();
const wrapAt = (v, size) => ((v % size) + size) % size;

on('drawOver', (g, camX, camY, now) => {
  const { width, height } = canvas, still = calmMotion.matches;
  if (sky.fog > .02) {
    g.globalAlpha = .62 * sky.fog;
    for (let n = 0; n < 5; n++) {
      const bank = fogBankAt(n), { width: w, height: h } = bank;
      g.drawImage(bank, Math.round(wrapAt(n * 530 + now / (34 + n * 6) - camX * (1 + n * .06), width + w) - w), Math.round(wrapAt(n * 311 + Math.sin(now / 5000 + n) * 20 - camY, height + h) - h));
    }
    g.globalAlpha = 1;
  }
  const dark = 1 - Math.min(sky.r, sky.g, sky.b) / 255, lamp = Math.min(1, Math.max(0, dark - .22) * 2.4);
  if (dark > .012) {
    const w = Math.ceil(width / LIGHT_SCALE), h = Math.ceil(height / LIGHT_SCALE);
    if (lightMap.width !== w || lightMap.height !== h) { lightMap.width = w; lightMap.height = h; }
    lightCtx.imageSmoothingEnabled = false;
    lightCtx.globalAlpha = 1;
    // Ein farbiger Schleier über dem Bild, in den die Lichter Löcher brennen. Echtes Multiplizieren sähe fast gleich aus, kostet aber viel mehr Zeit.
    const veil = [sky.r, sky.g, sky.b].map(v => Math.round(VEIL_TONE * (v / 255 - 1 + dark) / dark));
    lightCtx.globalCompositeOperation = 'copy';
    lightCtx.fillStyle = `rgba(${veil.join(', ')}, ${dark.toFixed(3)})`;
    lightCtx.fillRect(0, 0, w, h);
    lightCtx.globalCompositeOperation = 'destination-out';
    if (sky.night > .05) { const { x, y } = moonSpot(); glow('moon', x, y, 170, sky.night * (1 - sky.rain) * (1 - sky.fog * .6)); }
    const lamps = [], halos = [];
    if (lamp > 0) {
      for (const i of islandsInView) {
        const art = islandArt(i), { fx } = art, { x: bx, y: by } = boxOf(i), px = bx * TILE - camX - ISLAND_PAD, py = by * TILE - camY - ISLAND_PAD, dull = isOffRoute(i) ? .45 : 1;
        if (!fx.windows.length && !fx.lights.length) continue;
        art.shine ||= islandShine(art);
        lightCtx.globalAlpha = lamp * dull;
        lightCtx.drawImage(art.shine.glow, (px - GLOW_PAD) / LIGHT_SCALE, (py - GLOW_PAD) / LIGHT_SCALE);
        lamps.push([px, py, 0, 0, art.shine.windows, dull]);
        for (const b of fx.beams) halos.push([px + b.x, py + b.y, 30]), drawBeam(px + b.x, py + b.y, now / 2400 + i.x, lamp * dull);
      }
      const ships = game.ships.filter(s => s.x * TILE - camX > -99 && s.y * TILE - camY > -99 && s.x * TILE - camX < width + 99 && s.y * TILE - camY < height + 99)
        .map(s => [...lanternSpot(s.level, 'side', s.x % 2 === 0, s.x * TILE - camX, s.y * TILE - camY), 74]);
      ships.push([...lanternSpot(game.shipLevel, anim.view, anim.flip, camera.shipX * TILE - camX, camera.shipY * TILE - camY), 130 + game.shipLevel * 18]);
      ships.forEach(([x, y, r], n) => { const swing = still ? 0 : Math.sin(now / 320 + n * 2) * .05; glow('warm', x, y, r, lamp * (n === ships.length - 1 ? .85 : .6) + swing * lamp); lamps.push([x - 1, y - 1, 3, 3, 'warm', 1]); halos.push([x, y, 34]); });
      for (const s of game.sightings) glow('warm', s.x * TILE - camX + 16, s.y * TILE - camY + 16, 46, lamp * .6);      // Treibgut bleibt auch nachts zu finden
      emit('signLights', (x, y, r) => glow('warm', x, y, r, lamp * .75), camX, camY);
    }
    g.drawImage(lightMap, 0, 0, w * LIGHT_SCALE, h * LIGHT_SCALE);
    // warmer Schein, denn auf blauem Wasser allein sähe das Licht kalt aus
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r] of halos) { g.globalAlpha = lamp * .3; g.drawImage(GLOWS.warm, Math.round(x - r), Math.round(y - r), r * 2, r * 2); }
    g.globalCompositeOperation = 'source-over';
    for (const [x, y, w, h, color, dull] of lamps) {
      g.globalAlpha = lamp * dull;
      if (!w) { g.drawImage(color, x, y); continue; }        // alle Fenster einer Insel auf einmal
      g.fillStyle = LAMP_COLORS.warm;
      g.fillRect(Math.round(x), Math.round(y), w, h);
    }
    g.globalAlpha = 1;
  }
  if (sky.rain > .02 && !still) {
    const count = Math.round(width * height / 5200 * sky.rain), slant = sky.storm > .5 ? .42 : .2;
    g.fillStyle = 'rgba(206, 228, 246, .5)';
    for (let n = 0; n < count; n++) {
      const a = luckAt(n, 1, 31), b = luckAt(n, 2, 31), speed = .75 + a * .5, y = wrapAt(b * 4000 + now * speed - camY * .5, height + 60) - 30, x = wrapAt(a * 9000 + y * slant - camX * .5, width + 40) - 20;
      for (let s = 0; s < 3; s++) g.fillRect(Math.round(x + s * slant * 5), Math.round(y + s * 5), 1, 5);
    }
  }
  if (sky.storm > .5 && !still) {                 // sanftes, seltenes Leuchten am Rand, nie das ganze Bild
    if (now - flashAt > 9000 && Math.random() < .004) { flashAt = now; flashSpot = Math.random(); }
    const age = (now - flashAt) / 1100;
    if (age >= 0 && age < 1) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.sin(age * Math.PI) ** 2 * .34;
      g.drawImage(GLOWS.flash, width * flashSpot - 620, -420, 1240, 760);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
  }
});
// Kegel eines Leuchtturms, dreht sich langsam
function drawBeam(x, y, angle, strength) {
  if (x < -300 || y < -300 || x > canvas.width + 300 || y > canvas.height + 300) return;
  lightCtx.fillStyle = 'rgb(255, 236, 170)';
  for (const [long, wide] of [[210, .17], [150, .13], [90, .09]]) {
    lightCtx.globalAlpha = strength * .22;
    lightCtx.beginPath();
    for (const turn of [0, Math.PI]) {
      lightCtx.moveTo(x / LIGHT_SCALE, y / LIGHT_SCALE);
      for (const side of [-wide, wide]) lightCtx.lineTo((x + Math.cos(angle + turn + side) * long) / LIGHT_SCALE, (y + Math.sin(angle + turn + side) * long * .8) / LIGHT_SCALE);
    }
    lightCtx.fill();
  }
}

// ---------- Blick zum Horizont: Himmel, Wolken und Meer von der Seite, für Kampf und Hauptmenü ----------
// sky von oben nach unten, tint = Farbton des Meers und wie stark, sun = [x, y als Anteil des Himmels, Radius, Farbe]
const MOODS = {
  day: { sky: ['#2f7fd0', '#5aa6e6', '#93cdf3', '#d4eefb'], clouds: ['#ffffff', '#e4f1fa', '#b9d3e8'], tint: ['#2f7fd0', 0], sun: [.8, .3, 8, '#fff8d8'] },
  dawn: { sky: ['#4a6fb8', '#9aa6da', '#f3b8b8', '#ffe0b8'], clouds: ['#fff1e4', '#f6c6c4', '#b79bc8'], tint: ['#8a6a9a', .22], sun: [.76, .82, 10, '#fff3cc'] },
  dusk: { sky: ['#2c2a63', '#74428a', '#d9647a', '#ffa466', '#ffe3a0'], clouds: ['#ffcf9e', '#df8486', '#84508a'], tint: ['#7a3a78', .46], sun: [.87, .8, 13, '#fff2b8'] },
  night: { sky: ['#070d2a', '#0e1a44', '#1d3163', '#38568f'], clouds: ['#4a628f', '#31477a', '#1d2f5c'], tint: ['#081030', .55], sun: [.76, .34, 9, '#fdf8e2'], stars: true },
  storm: { sky: ['#1c232f', '#323d4c', '#4d5a68', '#7a8790'], clouds: ['#6c7885', '#4a5562', '#2b333f'], tint: ['#1a2430', .42] },
  dread: { sky: ['#14061f', '#3c0f3c', '#8a2440', '#e0603a', '#ffb45a'], clouds: ['#c4465a', '#74264c', '#3a1238'], tint: ['#240a2e', .42], sun: [.7, .8, 14, '#ffd88a'] },
};
const skyMood = () => (updateSky(), sky.storm > .5 || sky.rain > .5 ? 'storm' : sky.night > .5 ? 'night' : sky.day > .52 && sky.day < .65 ? 'dusk' : sky.day > .9 || sky.day < .02 ? 'dawn' : 'day');
const sceneries = new Map();
const SCENE_TILE = 512;              // Wolken und Meer wiederholen sich nach so vielen Pixeln
function scenery(mood, kind, w, h, horizon) {
  const id = [mood, kind, w, h, horizon].join('|');
  if (sceneries.has(id)) return sceneries.get(id);
  if (sceneries.size > 8) sceneries.clear();      // nach vielen Größenänderungen des Fensters
  const look = MOODS[mood], random = seeded(hashText(mood)), steps = [];
  for (let n = 0; n < look.sky.length - 1; n++) for (let s = 0; s < 3; s++) steps.push(ink(mixColor(look.sky[n], look.sky[n + 1], s / 3)));
  steps.push(ink(look.sky[look.sky.length - 1]));
  const [sunX, sunY, sunR, sunColor] = look.sun || [0, -9, 0, '#ffffff'], sx = sunX * w, sy = sunY * horizon;
  const back = pixelArt(w, horizon, (x, y) => {
    const d = Math.sqrt((x - sx) ** 2 + (y - sy) ** 2), light = look.sun ? Math.max(0, 1 - d / (sunR * 6)) * 2.2 : 0;
    if (d < sunR) return look.stars && Math.hypot(x - sx + 3, y - sy - 2) < 2.4 || look.stars && Math.hypot(x - sx - 3, y - sy + 3) < 1.6 ? ink('#d8d4c4') : ink(sunColor);
    return steps[Math.max(0, Math.min(steps.length - 1, Math.round(y / horizon * (steps.length - 1) + light + dither(x, y) * .9)))];
  });
  const g = back.getContext('2d');
  if (look.stars) for (let n = 0; n < w * horizon / 260; n++) { g.fillStyle = `rgba(255, 255, 255, ${(.3 + random() * .7).toFixed(2)})`; g.fillRect(Math.floor(random() * w), Math.floor(random() ** 1.4 * horizon * .85), random() < .12 ? 2 : 1, 1); }
  // Zwei Reihen Wolken mit flachem Boden, die hinteren kleiner und tiefer
  const clouds = [[7, .82, .13], [6, .5, .26]].map(([count, at, size]) => sprite(p => {
    for (let n = 0; n < count; n++) {
      const long = horizon * size * (1.8 + random() * 2.4), cx = (n + random() * .7) * SCENE_TILE / count, base = Math.round(horizon * (at + (random() - .5) * .28));
      const puffs = Array.from({ length: 6 }, (_, k) => { const u = (k + .5) / 3 - 1; return [u * long * .5, long * (.1 + random() * .16) * (1.25 - Math.abs(u))]; });
      for (let dx = -Math.ceil(long * .7); dx <= long * .7; dx++) {
        const top = Math.round(Math.max(0, ...puffs.map(([px, r]) => (Math.abs(dx - px) < r ? Math.sqrt(r * r - (dx - px) ** 2) * 1.15 : 0))));
        for (let y = 0; y < top; y++) {
          const u = (top - y) / Math.max(4, top) + dither(dx + 400, y) * .3;
          p(look.clouds[top - y > top - 2 && top > 3 || y > top * .62 + dither(dx + 400, y) * 3 ? 0 : u > .72 ? 2 : 1], ((Math.round(cx) + dx) % SCENE_TILE + SCENE_TILE) % SCENE_TILE, base - y);
        }
      }
    }
  }, SCENE_TILE, horizon));
  // Meer: am Horizont dicht und hell, vorne groß und dunkel
  const deep = h - horizon, tones = WATER_TONES[kind].map(c => mixColor(c, look.tint[0], look.tint[1])), farTone = mixColor(tones[3], look.sky[look.sky.length - 1], .45);
  const shades = [...[0, .34, .67].flatMap((t, n) => [mixColor(tones[n], tones[n + 1], 0), mixColor(tones[n], tones[n + 1], .5)]), tones[3], mixColor(tones[3], '#ffffff', .22), mixColor(tones[3], '#ffffff', .5)].map(ink);
  const near = makeNoise(random, 16, 64), far = makeNoise(random, 48, 64);
  const sea = pixelArt(SCENE_TILE, deep, (x, y) => {
    const d = (y + 1) / deep, row = Math.sqrt(d) * deep * .42;
    if (y === 0) return ink(farTone);
    const n = near(x / SCENE_TILE * 16, row * .8) * d + far(x / SCENE_TILE * 48, row * 1.3) * (1 - d), crest = near(x / SCENE_TILE * 16 + .4, row * .8 + .55) * d + far(x / SCENE_TILE * 48 + .3, row * 1.3 + .5) * (1 - d);
    if (n - crest > .24) return shades[n - crest > .36 ? 8 : 7];
    return shades[Math.max(0, Math.min(6, Math.round(5.6 - d * 3.4 + (n - .5) * 5 + dither(x, y) * .7)))];
  });
  const scene = { look, back, clouds, sea, w, h, horizon, sunX: sx, sunColor };
  sceneries.set(id, scene);
  return scene;
}
// time in ms, speed = wie schnell das Wasser vorbeizieht (Pixel pro Sekunde ganz vorne)
function drawScenery(g, scene, time, speed) {
  const { look, back, clouds, sea, w, h, horizon, sunX, sunColor } = scene, deep = h - horizon;
  const strip = (art, from, high, y, shift) => { for (let x = -Math.round(wrapAt(shift, SCENE_TILE)); x < w; x += SCENE_TILE) g.drawImage(art, 0, from, SCENE_TILE, high, x, y, SCENE_TILE, high); };
  g.drawImage(back, 0, 0);
  strip(clouds[0], 0, horizon, 0, time * speed * .00006);
  strip(clouds[1], 0, horizon, 0, time * speed * .00014 + 180);
  for (let from = 0, n = 0; from < deep; n++) {
    const high = Math.min(deep - from, 2 + n * 3), near = (from + high) / deep;
    strip(sea, from, high, horizon + from, time * speed * .001 * near + Math.sin(time / 900 + n) * near * 2);
    from += high;
  }
  if (!look.sun) return;
  g.fillStyle = sunColor;                        // Lichtstraße unter Sonne oder Mond
  for (let y = 1; y < deep; y += y < 10 ? 1 : 2) {
    const d = y / deep, beat = Math.floor(time / 170 + y * .7);
    for (let n = 0; n < 2; n++) {
      const luck = luckAt(y, beat, 41 + n), long = Math.round(2 + (4 + d * 16) * luckAt(y, beat, 47 + n));
      g.globalAlpha = (1 - d * .75) * .75 * luck;
      g.fillRect(Math.round(sunX + (luck - .5) * (6 + d * 46) - long / 2), horizon + y, long, 1);
    }
  }
  g.globalAlpha = 1;
}

// ---------- Hauptmenü: das eigene Schiff segelt in den Abend ----------
const menuView = makeCanvas(1, 1), menuCtx = menuView.getContext('2d');
let menuIsles = null;
function drawMenuIsles() {      // Umrisse ferner Inseln, von hinten nach vorne
  const isle = (seed, w, h, colors, extra) => {
    const random = seeded(seed), noise = makeNoise(random, 16, 4), heights = Array.from({ length: w }, (_, x) => Math.max(1, Math.round(Math.sin((x + .5) / w * Math.PI) ** .8 * h * (.35 + noise(x / w * 9, .5) * .75))));
    return sprite(p => {
      heights.forEach((top, x) => { p(colors[1], x, h + 20 - top, 1, top); p(colors[0], x, h + 20 - top, 1, Math.max(1, Math.round(top * (heights[x + 1] > top ? .5 : .16)))); if (x % 3 === 0) p(colors[2], x, h + 20 - Math.round(top * .3), 2, Math.round(top * .3)); });
      extra?.(p, heights, h + 20);
    }, w, h + 20);
  };
  const palm = (p, x, y, color) => { for (let n = 0; n < 9; n++) p(color, x + (n * n >> 5), y - n); for (const [dx, dy] of [[-4, 1], [-3, 0], [-2, -1], [-1, -1], [0, 0], [1, -1], [2, -1], [3, 0], [4, 1], [-3, 2], [3, 2]]) p(color, x + 2 + dx, y - 9 + dy, 1, 2); };
  return [
    { art: isle(11, 150, 34, ['#c9788c', '#a45c88', '#8c4e80']), x: .1, speed: .02, sink: 0 },
    { art: isle(29, 96, 20, ['#d98a86', '#b0628a', '#8f4f80']), x: .62, speed: .02, sink: 0 },
    { art: isle(5, 120, 26, ['#8a4a78', '#663a6c', '#4c2c5a'], (p, tops, base) => {
      for (const x of [22, 34, 91, 101]) palm(p, x, base - tops[x] + 2, '#4c2c5a');
      p('#d9a0a0', 60, base - tops[60] - 15, 4, 17); p('#a45c78', 62, base - tops[60] - 15, 2, 17); p('#3a2048', 59, base - tops[60] - 17, 6, 2); p('#fff2b8', 60, base - tops[60] - 19, 4, 2); p('#3a2048', 60, base - tops[60] - 21, 4, 2);
    }), x: .86, speed: .06, sink: 3 },
  ];
}
function drawMenuScene(ctx, now) {
  if (canvas.height < 20) return;
  const { width, height } = canvas, scale = Math.max(2, Math.round(height / 265)), w = Math.ceil(width / scale), h = Math.ceil(height / scale), g = menuCtx;
  if (menuView.width !== w || menuView.height !== h) { menuView.width = w; menuView.height = h; }
  g.imageSmoothingEnabled = false;
  const horizon = Math.max(1, Math.round(h * .6));
  drawScenery(g, scenery('dusk', 'ne', w, h, horizon), now, 42);
  menuIsles ||= drawMenuIsles();
  for (const { art, x, speed, sink } of menuIsles) {
    const span = w + 260, px = Math.round(wrapAt(x * span - now * speed * .12, span) - 160);
    g.drawImage(art, px, horizon - art.height + 1 + sink);
    g.globalAlpha = .3;                          // Spiegelung
    for (let r = 0; r < 12; r += 2) g.drawImage(art, 0, art.height - 2 - r, art.width, 1, px + Math.round(Math.sin(now / 500 + r) * 1.5), horizon + 2 + sink + r, art.width, 1);
    g.globalAlpha = 1;
  }
  for (let n = 0; n < 5; n++) {
    const x = Math.round(wrapAt(n * 97 + now / (60 + n * 12), w + 40) - 20), y = Math.round(h * (.16 + n * .055) + Math.sin(now / 900 + n) * 4);
    g.drawImage(gullFrames[[0, 1, 2, 1][Math.floor(now / 150 + n * 2) % 4]], x, y);
  }
  // Schiff mit Spiegelbild, Bugwelle und Laternen
  const ship = shipArts.player[2].side.pose(2, Math.floor(now / 190) % 2), bob = Math.sin(now / 800), x = Math.round(Math.max(4, w * .2 - ship.width / 2)), line = Math.round(h * .8), y = Math.round(line - ship.height + 3 + bob * 1.5);
  g.globalAlpha = .3;
  for (let r = 0; r < 42; r += 2) g.drawImage(ship, 0, ship.height - 4 - r * 1.6, ship.width, 1, x + Math.round(Math.sin(now / 340 + r * .6) * (1 + r * .06)), line + 2 + r, ship.width, 2);
  g.globalAlpha = 1;
  g.save();
  g.translate(x + ship.width / 2, y + ship.height / 2);
  g.rotate(Math.sin(now / 1300) * .018);
  g.drawImage(ship, -ship.width / 2, -ship.height / 2);
  g.restore();
  for (let n = 0; n < 34; n++) {
    const back = (now / 1500 + n / 34) % 1, side = n % 3;
    g.fillStyle = `rgba(255, 244, 226, ${((1 - back) * .85).toFixed(2)})`;
    g.fillRect(Math.round(x + ship.width - 12 - back * (ship.width + 70) + side * 3), line - 1 + side + Math.round(back * (n % 5) * 1.5), 3 + n % 4, 1);
  }
  for (let n = 0; n < 7; n++) {
    const t = (now / 480 + n / 7) % 1;
    g.fillStyle = 'rgba(255, 250, 240, .9)';
    g.fillRect(Math.round(x + ship.width - 12 + t * (7 + n)), Math.round(line - 1 - Math.sin(t * Math.PI) * (4 + n % 3 * 2)), 2, 1);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(menuView, 0, 0, w * scale, h * scale);
}
