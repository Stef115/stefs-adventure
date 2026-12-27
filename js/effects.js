// ---------- Kampfeffekte: was in der Kampfszene zu jedem Zug zu sehen ist, dazu Seekönige und die Flaggschiffe der Kaiser ----------
// Nur Bilder, keine Regeln. battleScene (js/battle.js) ruft fightAura und moveEffect auf und gibt ihnen den Ort beider Seiten:
//   at = { ours: { x, y, w, h }, foe: { x, y, w, h }, line } · x, y = Mitte der Seite, line = Höhe der Wasserlinie
// Neuer besonderer Zug: eine Funktion in MOVE_EFFECTS mit dem Schlüssel aus SPECIALS. age läuft von 0 bis 1.

// ---------- Bausteine ----------
const easeOut = u => 1 - (1 - Math.max(0, Math.min(1, u))) ** 3;
const phase = (age, from, to) => Math.max(0, Math.min(1, (age - from) / (to - from)));
const dot = (g, color, x, y, w = 1, h = w) => { g.fillStyle = color; g.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), w, h); };
// Zufall, der für dieselben Zahlen immer gleich ist, auch dicht nebeneinander liegende geben ganz verschiedene Werte
const chanceOf = (n, a, b) => Math.abs(Math.sin(n * 127.1 + a * 311.7 + b * 74.7) * 43758.5453) % 1;
// Leuchtende Kugel: Umriss, Farbe, heller Kern
function orb(g, [dark, mid, light], x, y, r) {
  for (const [color, size] of [[dark, r], [mid, r * .78], [light, r * .5], ['#ffffff', r * .24]]) {
    g.fillStyle = color;
    for (let dy = -Math.round(size); dy <= size; dy += 2) { const w = Math.round(Math.sqrt(Math.max(0, size * size - dy * dy)) / 2) * 2; g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 2); }
  }
}
// Ring aus Quadraten, unten flacher wie auf dem Wasser
function pixelRing(g, color, x, y, r, size, squash = .7) {
  g.fillStyle = color;
  const count = Math.max(10, Math.round(r * 5 / size));
  for (let n = 0; n < count; n++) { const a = n / count * Math.PI * 2; g.fillRect(Math.round(x + Math.cos(a) * r - size / 2), Math.round(y + Math.sin(a) * r * squash - size / 2), size, size); }
}
function impactStar(g, x, y, age, size, [dark, mid, light]) {
  if (age <= 0 || age >= 1) return;
  g.globalAlpha = Math.min(1, (1 - age) * 1.8);
  for (let n = 0; n < 10; n++) {
    const a = n * Math.PI / 5 + .3, from = size * age * .5, to = size * (.35 + easeOut(age) * (n % 2 ? .6 : 1));
    for (let r = from; r < to; r += 3) dot(g, r > to * .72 ? dark : r > to * .45 ? mid : light, x + Math.cos(a) * r, y + Math.sin(a) * r * .8, n % 2 ? 2 : 3);
  }
  if (age < .4) { dot(g, light, x, y, Math.round(size * .5)); dot(g, '#ffffff', x, y, Math.round(size * .3)); }
  g.globalAlpha = 1;
}
function zigzag(g, x0, y0, x1, y1, salt, colors, wide = 3) {
  let [px, py] = [x0, y0];
  for (let n = 1; n <= 7; n++) {
    const end = n === 7, nx = end ? x1 : x0 + (x1 - x0) * n / 7 + (chanceOf(n, salt, 91) - .5) * 26, ny = y0 + (y1 - y0) * n / 7, steps = Math.max(2, Math.hypot(nx - px, ny - py) / 2);
    for (let s = 0; s < steps; s++) { const x = px + (nx - px) * s / steps, y = py + (ny - py) * s / steps; dot(g, colors[0], x, y, wide + 2); dot(g, colors[1], x, y, wide); }
    for (let s = 0; s < steps; s += 1.5) dot(g, colors[2], px + (nx - px) * s / steps, py + (ny - py) * s / steps, 1);
    [px, py] = [nx, ny];
  }
}
// Element, das an einer Seite hochzüngelt: Feuer und Glut steigen, Eis und Frost stehen als Zacken, Blitze springen
function elementCloud(g, element, { x, y, w, h }, line, time, strength) {
  const colors = ELEMENTS[element], drifts = element === 'smoke' || element === 'sand';
  if (!drifts && !['ice', 'frost', 'storm'].includes(element)) for (let n = 0; n * 4 < w; n++) {      // Flammenzungen oder Wellen am Rumpf
    const px = x - w / 2 + n * 4 + 2, edge = 1 - Math.abs(n * 4 / w - .5) * .8, high = (10 + 24 * Math.abs(Math.sin(time * 19 + n * 1.9)) * Math.abs(Math.sin(n * .9 + time * 5))) * edge * strength;
    for (const [color, part, wide] of [[colors[0], 1, 5], [colors[1], .72, 4], [colors[2], .34, 2]]) { g.globalAlpha = Math.min(1, strength * 1.15); g.fillStyle = color; g.fillRect(Math.round(px - wide / 2), Math.round(line - high * part), wide, Math.ceil(high * part)); }
  }
  const count = Math.round(w / (element === 'ice' || element === 'frost' ? 5 : 2));
  for (let n = 0; n < count; n++) {
    const luck = chanceOf(n, 3, 17), speed = 3 + chanceOf(n, 9, 2) * 3, px = x - w / 2 + (n + .5) / count * w, rise = (time * speed + chanceOf(n, 7, 5)) % 1;
    if (element === 'ice' || element === 'frost') {
      const high = (8 + luck * 20) * strength;
      for (let r = 0; r < high; r += 2) { const wide = Math.max(1, Math.round(5 * (1 - r / high))); g.globalAlpha = .8 * strength; dot(g, colors[r / high > .6 ? 2 : 1], px + r * (luck - .5) * .4, line - r, wide, 2); if (wide > 2) dot(g, colors[2], px - 1 + r * (luck - .5) * .4, line - r, 1, 2); }
      g.globalAlpha = (1 - rise) * strength; dot(g, '#ffffff', px, line - 12 - rise * h * .7, 2);
    } else if (element === 'storm') {
      if ((n * 3 + Math.floor(time * 24)) % 7 < 2) { g.globalAlpha = .9 * strength; const top = line - h * (.35 + luck * .6); for (let r = 0; r < 14; r++) dot(g, colors[r % 3 ? 1 : 2], px + (Math.floor(r / 4) % 2 ? 3 : -2) + r % 4, top + r * 2, 2); }
      g.globalAlpha = .3 * strength; dot(g, colors[0], px, line - 6 - rise * h * .4, 5, 3);
    } else {
      const lift = rise * h * (drifts ? .9 : .75), sway = Math.sin(time * 9 + n) * (3 + rise * 7), size = Math.max(2, Math.round((drifts ? 12 - rise * 5 : 6 - rise * 4) * (.6 + luck * .6)));
      g.globalAlpha = (1 - rise) * .85 * strength;
      dot(g, colors[drifts ? n % 3 : rise > .5 ? 0 : 1], px + sway, line - 2 - lift, size, Math.round(size * (element === 'tide' ? .7 : 1.3)));
      g.globalAlpha = (1 - rise) * .5 * strength;
      dot(g, colors[1], px - sway * .6, line - 6 - lift * .6, 3);
    }
  }
  g.globalAlpha = 1;
}
const crewDots = [['#f6cfa8', '#d8322a', '#2c6a9a'], ['#c98a5b', '#e8b83e', '#a83a30'], ['#ffdfc4', '#2b2430', '#3c7a48'], ['#8f5a38', '#ffffff', '#5a4a86']];
function tinySailor(g, x, y, n, side, foe) {       // springender Matrose mit Säbel
  const [skin, head, shirt] = crewDots[n % 4];
  dot(g, OUTLINE, x, y, 7, 11); dot(g, skin, x, y - 3, 5, 3); dot(g, foe ? '#2a2430' : head, x, y - 5, 5, 2); dot(g, foe ? '#a82e26' : shirt, x, y + 1, 5, 4); dot(g, '#3a2a20', x - 1, y + 5, 2, 3); dot(g, '#3a2a20', x + 2, y + 4, 2, 2);
  for (let s = 0; s < 5; s++) dot(g, s ? '#eef4fa' : GOLD, x + side * (4 + s), y - s, 2);
}
const drawnSprites = {};
const effectSprite = (name, w, h, draw) => drawnSprites[name] ||= sprite(draw, w, h);
function drawBig(g, art, x, y, scale) { g.drawImage(art, Math.round(x - art.width * scale / 2), Math.round(y - art.height * scale / 2), Math.round(art.width * scale), Math.round(art.height * scale)); }

// Holzschilde klappen vor dem Schiff hoch, bei einem Treffer sprühen Funken
function shieldWall(g, side, line, up, time, color = ['#5a3418', '#a8733c', '#c99458']) {
  const count = Math.max(3, Math.round(side.w / 13)), wide = side.w * .8 / count, high = Math.round(20 * easeOut(up));
  for (let n = 0; n < count; n++) {
    const x = Math.round(side.x - side.w * .4 + n * wide), y = Math.round(line - 5 - high + (n % 2)), w = Math.ceil(wide) - 1;
    g.fillStyle = OUTLINE; g.fillRect(x - 1, y - 1, w + 2, high + 2);
    g.fillStyle = color[1]; g.fillRect(x, y, w, high);
    g.fillStyle = color[2]; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, high);
    g.fillStyle = color[0]; g.fillRect(x + (w >> 1), y + 2, 1, Math.max(0, high - 2));
    if (high > 12) dot(g, GOLD, x + w / 2, y + high / 2, 4);
  }
}
function sparks(g, x, y, age, salt, colors = ['#ffe07a', '#ffffff']) {
  if (age <= 0 || age >= 1) return;
  g.globalAlpha = 1 - age;
  for (let n = 0; n < 12; n++) { const a = chanceOf(n, salt, 5) * Math.PI * 2, r = age * (10 + chanceOf(n, salt, 6) * 22); dot(g, colors[n % 2], x + Math.cos(a) * r, y + Math.sin(a) * r * .8 + age * age * 14, n % 3 ? 2 : 3); }
  g.globalAlpha = 1;
}
function grapple(g, from, to, line, age, foe) {      // Enterhaken und Matrosen, die an ihnen hinüberfliegen
  const side = Math.sign(to.x - from.x), x0 = from.x + side * from.w * .3, x1 = to.x - side * to.w * .22, reach = easeOut(phase(age, 0, .22)), fade = 1 - phase(age, .8, 1);
  g.globalAlpha = fade;
  for (let k = 0; k < 3; k++) {
    const y0 = line - 26 - k * 9, y1 = line - 20 - k * 10, tip = x0 + (x1 - x0) * reach;
    for (let s = 0; s <= 1; s += .03) { const x = x0 + (tip - x0) * s; dot(g, '#e8d2a0', x, y0 + (y1 - y0) * s + Math.sin(s * Math.PI) * 7, 2, 1); }
    dot(g, '#c4ccd6', tip, y0 + (y1 - y0) * reach, 4); dot(g, '#c4ccd6', tip - side * 2, y0 + (y1 - y0) * reach - 3, 2);
  }
  for (let n = 0; n < 5; n++) {
    const u = phase(age, .14 + n * .06, .6 + n * .06);
    if (u > 0 && u < 1) tinySailor(g, x0 + (x1 - x0) * u, line - 24 - Math.sin(u * Math.PI) * (22 + n % 3 * 7), n, side, foe);
  }
  g.globalAlpha = 1;
  for (let n = 0; n < 4; n++) impactStar(g, x1 + (chanceOf(n, 1, 8) - .5) * 34, line - 16 - chanceOf(n, 2, 8) * 24, phase(age, .5 + n * .09, .72 + n * .09), 12, ['#9fb0c2', '#eef4fa', '#ffffff']);
}

// ---------- Die eigenen Züge ----------
const MOVE_EFFECTS = {
  board: (g, at, age) => grapple(g, at.ours, at.foe, at.line, age),
  cover(g, at, age, fx) {
    shieldWall(g, at.ours, at.line, Math.min(phase(age, 0, .18), 1 - phase(age, .85, 1)), age);
    if (fx.plan === 'cannons' || fx.charging) for (let n = 0; n < 4; n++) sparks(g, at.ours.x + at.ours.w * (.1 + n * .1), at.line - 16 - n % 2 * 6, phase(age, .3 + n * .1, .6 + n * .1), n);
  },
  conqueror(g, at, age) {      // der Himmel wird dunkel, Wellen aus Haki rollen über den Gegner
    const power = Math.sin(Math.min(1, age * 1.15) * Math.PI) ** .6;
    g.fillStyle = `rgba(26, 0, 14, ${(.62 * power).toFixed(3)})`; g.fillRect(0, 0, SCENE_W, SCENE_H);
    for (let n = 0; n < 5; n++) {
      const u = phase(age, n * .11, .5 + n * .11);
      if (u <= 0 || u >= 1) continue;
      g.globalAlpha = (1 - u) * .95; pixelRing(g, '#14020a', at.ours.x, at.line - 34, u * 260 + 4, 7, .55); pixelRing(g, n % 2 ? '#ff4a5e' : '#d8203a', at.ours.x, at.line - 34, u * 260, 4, .55);
    }
    g.globalAlpha = 1;
    const beat = Math.floor(age * 11);
    if (power > .3) for (let n = 0; n < 3; n++) zigzag(g, at.foe.x - 60 + chanceOf(n, beat, 1) * 130, 0, at.foe.x - 40 + chanceOf(n, beat, 2) * 80, at.line - 8, beat * 7 + n, ['#14020a', '#d8203a', '#ffc0c8'], 2);
    zigzag(g, at.ours.x, at.line - 70, at.ours.x + (chanceOf(1, beat, 3) - .5) * 60, 4, beat, ['#14020a', '#ff4a5e', '#ffffff'], 2);
  },
  armament(g, at, age) {       // eine riesige schwarze Faust
    const fist = effectSprite('fist', 13, 14, p => drawFist(p, 0, 0)), u = phase(age, .08, .42), x = at.ours.x + (at.foe.x - 14 - at.ours.x) * u ** 1.6, y = at.line - 42 + Math.sin(u * Math.PI) * -12, fade = 1 - phase(age, .72, 1);
    if (u < 1) for (let n = 1; n < 7; n++) { g.globalAlpha = .28 - n * .035; drawBig(g, fist, x - n * 11 * u, y, 1 + u * 3.2 - n * .18); }
    g.globalAlpha = fade;
    if (u >= 1) for (let n = 0; n < 3; n++) { const r = phase(age, .42 + n * .07, .85 + n * .05); g.globalAlpha = (1 - r) * .9; pixelRing(g, ['#c4c6f0', '#5c5d84', '#8a2a48'][n], x, y, 18 + r * 70, 4, .8); }
    g.globalAlpha = fade;
    drawBig(g, fist, x + (u >= 1 ? Math.sin(age * 90) * 2 * (1 - phase(age, .42, .6)) : 0), y, 1.2 + u * 3.2);
    impactStar(g, x + 22, y, phase(age, .41, .72), 46, ['#2c2c40', '#7a7ba6', '#ffffff']);
  },
  logia(g, at, age, fx) {      // das eigene Schiff wird zum Element, eine Welle davon rollt zum Gegner
    const [dark, mid, light] = ELEMENTS[fx.element], power = Math.sin(age * Math.PI) ** .5;
    elementCloud(g, fx.element, { ...at.ours, w: at.ours.w * 1.25, h: at.ours.h * 1.3 }, at.line, age * 1.6, power);
    const u = phase(age, .18, .6), x = at.ours.x + (at.foe.x - at.ours.x) * u;
    if (u > 0 && age < .75) for (let n = 0; n < 34; n++) { const back = chanceOf(n, 4, 21), lift = chanceOf(n, 5, 21); g.globalAlpha = (1 - phase(age, .55, .75)) * (1 - back * .5); dot(g, [light, mid, dark][Math.floor(back * 3)], x - back * 58 * u, at.line - 8 - lift * (44 - back * 20) - Math.sin(age * 30 + n) * 3, 4 + Math.round((1 - back) * 7)); }
    g.globalAlpha = 1;
    impactStar(g, at.foe.x, at.line - 28, phase(age, .56, .92), 44, [dark, mid, light]);
  },
  zoan(g, at, age) {           // ein Tier stürmt vor und schlägt mit den Krallen zu
    const beast = effectSprite('beast', 12, 12, ICONS.zoan), u = phase(age, .05, .42), x = at.ours.x + (at.foe.x - 26 - at.ours.x) * u ** 1.4, y = at.line - 34 - Math.abs(Math.sin(u * Math.PI * 2)) * 16;
    if (age < .62) {
      for (let n = 1; n < 5; n++) { g.globalAlpha = .22 - n * .04; drawBig(g, beast, x - n * 12, y, 4.4); }
      g.globalAlpha = 1 - phase(age, .5, .62); drawBig(g, beast, x, y, 3 + u * 2);
      for (let n = 0; n < 5 && u < 1; n++) { g.globalAlpha = .7; dot(g, '#ffffff', x - 30 - n * 9, at.line - 3 - chanceOf(n, Math.floor(age * 40), 3) * 12, 4, 3); }
    }
    for (let k = 0; k < 3; k++) {
      const s = phase(age, .4 + k * .05, .58 + k * .05), fade = 1 - phase(age, .72, .95);
      for (let r = 0; r < s * 52; r += 2) { g.globalAlpha = fade; const wide = 2 + Math.round(Math.sin(r / 52 * Math.PI) * 4), px = at.foe.x + 18 + k * 13 - r * .7, py = at.line - 64 + r * 1.05; dot(g, '#7a1420', px + 1, py + 1, wide + 2); dot(g, '#ffffff', px, py, wide); }
    }
    g.globalAlpha = 1;
  },
  paramecia(g, at, age) {      // ein Strudel verdreht dem Gegner den Kopf
    const power = Math.sin(age * Math.PI) ** .5, turn = age * 14;
    for (let a = 0; a < 26; a += .13) { const r = a * 2.5 * easeOut(age * 2.2); g.globalAlpha = power * (1 - a / 34); dot(g, ['#8a3fd0', '#c48aff', '#f0dcff'][Math.floor(a * 1.3) % 3], at.foe.x + Math.cos(a + turn) * r, at.line - 34 + Math.sin(a + turn) * r * .75, a > 14 ? 4 : 3); }
    for (let n = 0; n < 6; n++) { const a = n * 1.05 - turn * .5, r = 54 + Math.sin(age * 20 + n) * 6; g.globalAlpha = power; pixelRing(g, '#d0a0ff', at.foe.x + Math.cos(a) * r, at.line - 36 + Math.sin(a) * r * .5, 5, 2, 1); }
    g.globalAlpha = 1;
  },
  weapon(g, at, age, fx) {     // eine gewaltige Schneide fliegt durch die Luft
    const color = fx.blade || '#8ff0ff', u = phase(age, .1, .5), x = at.ours.x + 10 + (at.foe.x + 60 - at.ours.x) * u, fade = 1 - phase(age, .5, .62);
    if (age < .16) impactStar(g, at.ours.x + at.ours.w * .3, at.line - 40, age / .16, 26, [color, '#ffffff', '#ffffff']);
    if (u > 0 && fade > 0) for (let k = 3; k >= 0; k--) for (let a = -1.15; a <= 1.15; a += .06) {
      const wide = Math.max(1, Math.round((k ? 7 : 5) * Math.cos(a * 1.25))); g.globalAlpha = fade * (k ? .34 - k * .07 : 1);
      dot(g, k ? color : '#ffffff', x - k * 9 + Math.cos(a) * 26 - 20, at.line - 38 + Math.sin(a) * 46, wide, 4); if (!k) dot(g, color, x + Math.cos(a) * 26 - 20 - wide, at.line - 38 + Math.sin(a) * 46, 3, 4);
    }
    const cut = phase(age, .5, .62), gone = 1 - phase(age, .78, 1);      // danach öffnet sich der Schnitt
    g.globalAlpha = gone;
    if (cut) for (let s = 0; s < cut; s += .02) { const wide = Math.round(Math.sin(s * Math.PI) * 6 * gone) + 1; dot(g, color, at.foe.x - 60 + s * 120, at.line - 14 - s * 48, 3, wide + 4); dot(g, '#ffffff', at.foe.x - 60 + s * 120, at.line - 14 - s * 48, 3, wide); }
    g.globalAlpha = 1;
  },
  doctor(g, at, age) {
    const power = Math.sin(age * Math.PI) ** .6;
    g.globalAlpha = power * .5; for (let n = 0; n < 3; n++) pixelRing(g, '#7dff9a', at.ours.x, at.line - 4, at.ours.w * (.3 + ((age * 2 + n / 3) % 1) * .5), 3, .25);
    for (let n = 0; n < 9; n++) { const u = (age * 1.5 + n * .37) % 1, x = at.ours.x + (chanceOf(n, 1, 12) - .5) * at.ours.w * 1.1, y = at.line - 6 - u * 66, big = n % 3 ? 3 : 4; g.globalAlpha = power * (1 - u); dot(g, '#1c5c3a', x, y, big * 3 + 2, big + 2); dot(g, '#1c5c3a', x, y, big + 2, big * 3 + 2); dot(g, '#7dff9a', x, y, big * 3, big); dot(g, '#7dff9a', x, y, big, big * 3); dot(g, '#ffffff', x, y, big); }
    g.globalAlpha = 1;
  },
  cook(g, at, age) {
    const meat = effectSprite('meat', 12, 12, ICONS.cook), power = Math.sin(age * Math.PI) ** .5;
    for (let n = 0; n < 4; n++) { const u = phase(age, n * .08, .7 + n * .08); if (u > 0 && u < 1) { g.globalAlpha = 1; drawBig(g, meat, at.ours.x + (n - 1.5) * 22, at.line - 20 - Math.sin(u * Math.PI) * (34 + n % 2 * 14), 2); } }
    for (let n = 0; n < 14; n++) { const u = (age * 2 + n * .21) % 1; g.globalAlpha = power * (1 - u) * .8; dot(g, n % 3 ? '#ffffff' : '#ffe07a', at.ours.x + (chanceOf(n, 1, 14) - .5) * at.ours.w + Math.sin(u * 7 + n) * 4, at.line - 24 - u * 46, 2 + n % 3); }
    g.globalAlpha = 1;
  },
  shipwright(g, at, age) {
    shieldWall(g, at.ours, at.line + 4, Math.min(phase(age, 0, .2), 1 - phase(age, .88, 1)), age, ['#4d5666', '#8c98a8', '#eef4fa']);
    for (let n = 0; n < 5; n++) sparks(g, at.ours.x + (n - 2) * at.ours.w * .16, at.line - 12 - n % 2 * 5, phase(age, .14 + n * .12, .4 + n * .12), n + 9, ['#ffb52e', '#ffffff']);
  },
  archaeologist(g, at, age) {      // Zielkreuz rastet auf der Schwachstelle ein
    const lock = easeOut(phase(age, 0, .4)), x = at.foe.x + Math.sin(age * 9) * 40 * (1 - lock), y = at.line - 30 + Math.cos(age * 7) * 18 * (1 - lock), r = 62 - lock * 44, fade = 1 - phase(age, .85, 1), blink = lock < 1 || Math.floor(age * 16) % 2;
    g.globalAlpha = fade;
    for (const [color, grow] of [['#4a0c10', 1], [blink ? '#ff4a3a' : '#ffe07a', 0]]) { pixelRing(g, color, x + grow, y + grow, r, 3, 1); pixelRing(g, color, x + grow, y + grow, r * .45, 2, 1); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let s = r * .7; s < r * 1.45; s += 2) dot(g, color, x + dx * s + grow, y + dy * s + grow, 3); }
    dot(g, blink ? '#ffffff' : '#ffe07a', x, y, 5);
    for (let n = 0; n < 6; n++) { const a = n * 1.05 + age * 3; stamp((c, px, py, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x + Math.cos(a) * (r + 24)) + px, Math.round(y + Math.sin(a) * (r + 24) * .6) + py, w, h); }, '#8fe8ff', 0, 0, [['#.#', '.#.', '##.'], ['##.', '.##', '#..'], ['.#.', '###', '#.#']][n % 3]); }
    g.globalAlpha = 1;
  },
};

// ---------- Was der Gegner tut ----------
const focusOf = ({ foe, line }) => foe.focus || { x: foe.x, y: line - 44 };      // hier sammelt der Gegner Kraft, Meerestiere im Maul
function foeEffect(g, at, age, fx) {
  if (fx.plans && !fx.charging) return;                        // Seekönige rammen und tauchen, das zeigt ihr eigenes Bild
  if (fx.charging) {                                          // der große Schlag
    if (!fx.taken) return;
    const colors = fx.foeElement ? ELEMENTS[fx.foeElement] : ['#8c1f1a', '#ff5a3a', '#ffe9a0'], u = phase(age, .06, .4), from = focusOf(at), x = from.x + (at.ours.x + 10 - from.x) * u ** 1.3, y = from.y + (at.line - 30 - from.y) * u;
    if (u < 1) for (let n = 12; n >= 0; n--) { g.globalAlpha = 1 - n / 14; const r = (15 - n) * (.65 + u * .6); if (n) { g.globalAlpha = .5 - n / 26; orb(g, [colors[0], colors[0], colors[1]], x + n * 9 * u, y - n * u, r); } else orb(g, colors, x, y, r); }
    g.globalAlpha = 1;
    impactStar(g, at.ours.x + 8, at.line - 28, phase(age, .38, .85), fx.result === 'braced' ? 40 : 66, colors);
    if (fx.result !== 'braced') for (let n = 0; n < 2; n++) { const r = phase(age, .4 + n * .08, .85 + n * .08); if (r > 0 && r < 1) { g.globalAlpha = 1 - r; pixelRing(g, colors[1], at.ours.x + 8, at.line - 24, 14 + r * 90, 5, .7); } }
    g.globalAlpha = 1;
  } else if (fx.plan === 'cover') shieldWall(g, { ...at.foe, w: Math.min(100, at.foe.w) }, at.line, Math.min(phase(age, 0, .18), 1 - phase(age, .85, 1)), age, ['#3a2016', '#7a4630', '#a86a48']);
  else if (fx.plan === 'board' && (fx.taken || fx.move === 'board')) grapple(g, at.foe, at.ours, at.line, Math.max(0, age - .06), true);
}
// Alles, was in dieser Runde zu sehen ist. fx: siehe act() in js/tactics.js
function moveEffect(g, at, age, fx) {
  if (age < 0 || age > 1) return;
  const frozen = fx.move === 'conqueror';                      // die Gegner sind vor Angst erstarrt
  if (!frozen) foeEffect(g, at, age, fx);
  MOVE_EFFECTS[fx.move]?.(g, at, age, fx);
  g.globalAlpha = 1;
  // Angriff geht durch einen Logia-Nutzer hindurch: er löst sich kurz auf
  if (fx.passes && fx.foeElement) for (let n = 0; n < 26; n++) { const u = phase(age, .15 + chanceOf(n, 1, 33) * .2, .8), a = chanceOf(n, 2, 33) * Math.PI * 2; if (u > 0 && u < 1) { g.globalAlpha = 1 - u; dot(g, ELEMENTS[fx.foeElement][n % 3], at.foe.x + Math.cos(a) * u * 56, at.line - 30 + Math.sin(a) * u * 34, 6 - Math.round(u * 3)); } }
  // Konter: das Element zerspringt
  if (fx.breaks && fx.foeElement) for (let n = 0; n < 20; n++) { const u = phase(age, .4, 1), a = n * .8; if (u > 0) { g.globalAlpha = 1 - u; const x = at.foe.x + Math.cos(a) * u * (50 + n * 2), y = at.line - 34 + Math.sin(a) * u * 40 + u * u * 26; dot(g, ELEMENTS[fx.foeElement][0], x + 1, y + 1, 7, 5); dot(g, ELEMENTS[fx.foeElement][2], x, y, 5, 4); } }
  g.globalAlpha = 1;
}
// Alles, was moveEffect über eine gespielte Runde wissen muss. r = Ergebnis von playRound, who = wer den besonderen Zug macht
function roundEffect({ move, plan, result, charging, dealt, taken }, who, { place, soft, threat }) {
  const special = !!SPECIALS[move];
  return {
    move, plan, result, charging, taken, plans: !!place.plans, length: special ? .44 : .32,
    element: who ? logiaElement(who) : null, blade: who?.weapon ? weaponGlow(who.weapon) : null, foeElement: threatLook(place).element,
    passes: soft && !special && dealt > 0, breaks: soft && !!(threat?.breaks?.includes(move) || threat?.opens?.includes(move)),
  };
}
// Was man dem Gegner auch zwischen den Zügen ansieht. look = { element, seastone }, state = { calmed, charging }
const threatLook = place => { const threat = threatOf(place); return !threat ? {} : threat.id === 'logia' ? { element: logiaElement({ name: threat.who, power: threat.power }) } : { seastone: threat.id === 'seastone' }; };
function fightAura(g, at, time, look, { calmed = false, charging = false } = {}) {
  if (look.element) elementCloud(g, look.element, { ...at.foe, w: Math.min(110, at.foe.w * 1.05) }, at.line, time * .55, calmed ? .28 : .8);
  if (look.seastone) {                                        // blaugrüne Kristallplatten am Rumpf, davor glitzert es
    const w = Math.min(90, at.foe.w), count = Math.round(w / 11);
    for (let n = 0; n < count; n++) {
      const x = at.foe.x - w * .42 + n * w * .84 / Math.max(1, count - 1), y = at.line - 9 + n % 2 * 2;
      for (let r = -5; r <= 5; r++) { const wide = 8 - Math.abs(r) * 1.4; dot(g, r < -3 || r > 3 ? '#0c4a62' : r < 0 ? '#5fd8f0' : '#1f86a8', x, y + r, Math.max(1, Math.round(wide)), 1); }
      dot(g, '#e8feff', x - 1, y - 2, 1, 2);
      if ((n * 5 + Math.floor(time * 12)) % 13 === 0) { dot(g, '#ffffff', x, y - 3, 7, 1); dot(g, '#ffffff', x, y - 3, 1, 7); }
    }
  }
  if (!charging) return;                                      // Kraft sammelt sich, gleich kommt der große Schlag
  const colors = look.element ? ELEMENTS[look.element] : ['#8c1f1a', '#ff5a3a', '#ffe9a0'], { x, y } = focusOf(at), beat = .5 + .5 * Math.sin(time * 26);
  for (let n = 0; n < 34; n++) { const u = (time * 2.4 + chanceOf(n, 1, 44)) % 1, a = chanceOf(n, 2, 44) * Math.PI * 2, r = (1 - u) * 62; g.globalAlpha = u; dot(g, colors[1 + n % 2], x + Math.cos(a) * r, y + Math.sin(a) * r * .8, 2 + n % 3); }
  g.globalAlpha = .3 + beat * .25; orb(g, [colors[0], colors[0], colors[1]], x, y, 19 + beat * 5);
  g.globalAlpha = 1; orb(g, colors, x, y, 11 + beat * 3);
}

// ---------- Flaggschiffe der vier Kaiser, in der Reihenfolge von EMPERORS ----------
// hull = Reling, Schatten darunter, helle und dunkle Planke, Kiel. extra malt Galionsfigur und Schmuck.
const EMPEROR_SHIPS = [
  { sail: ['#f4e8ff', '#cdb4e6', '#9a7cc0'], flag: '#ffb3c7', trim: '#f6efdc', emblem: SKULL, mark: '#6a2a8a', hull: ['#ffffff', '#a89d8c', '#e6dfcf', '#cfc6b4', '#8a7f70'],
    extra(p, o, t) { for (let x = 6; x < 60; x += 9) { p('#ffffff', o + x, t + 49, 2, 11); p('#a89d8c', o + x + 2, t + 51, 1, 8); } p(OUTLINE, o + 58, t + 31, 12, 11); p('#f6efdc', o + 59, t + 32, 10, 8); p('#2a1a3c', o + 61, t + 34, 2, 3); p('#2a1a3c', o + 66, t + 34, 2, 3); p('#b040ff', o + 61, t + 35, 1); p('#b040ff', o + 66, t + 35, 1); for (const x of [60, 63, 66]) p('#2a1a3c', o + x, t + 39, 1, 2); } },
  { sail: ['#6fd8e8', '#2f9ab8', '#176a8a'], flag: '#c3e02f', trim: GOLD, emblem: ['#..#..#', '#..#..#', '#..#..#', '#######', '...#...', '...#...', '...#...'], mark: '#ffe89a', hull: ['#7fd8e8', '#123a52', '#2a6a88', '#1f526e', '#0c2a3e'],
    extra(p, o, t) { for (let n = 0; n < 10; n++) { p('#dffaff', o + 57 + n, t + 40 - Math.round(Math.sin(n / 9 * 2.6) * 12), 3, 3); p('#38b0d0', o + 57 + n, t + 43 - Math.round(Math.sin(n / 9 * 2.6) * 12), 3, 6); } p(GOLD, o + 4, t + 36, 14, 2); for (const x of [4, 10, 16]) p(GOLD_LIGHT, o + x, t + 31, 2, 5); for (let x = 12; x < 58; x += 6) p('#7fd8e8', o + x, t + 57, 4, 1); } },
  { sail: ['#7a4a9c', '#57306f', '#371a4a'], flag: '#ffb03a', trim: '#d8392c', emblem: ['..###..', '.#####.', '#######', '#.#.#.#', '#######', '.#####.', '..###..'], mark: '#ffc04a', hull: ['#d8392c', '#2a0e28', '#5a2f4a', '#452238', '#1c0a1c'],
    extra(p, o, t) { for (const [x, y] of [[6, 26], [20, 30], [27, 24], [42, 27], [47, 32], [59, 28]]) { p('#2a0e28', o + x + 1, t + y - 3, 1, 3); p('#8c1f1a', o + x, t + y, 4, 6); p('#ff8a2a', o + x, t + y + 1, 4, 4); p('#fff2b0', o + x + 1, t + y + 2, 2, 2); } p('#d8392c', o - 1, t + 33, 18, 2); p(GOLD, o - 3, t + 32, 3); p(GOLD, o + 16, t + 32, 3); } },
  { sail: ['#4a4048', '#2f272e', '#1a1418'], flag: '#ff5a18', trim: '#ff5a18', emblem: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'], mark: '#ff7a1e', hull: ['#6a5a66', '#0c080c', '#332a32', '#251e25', '#0a060a'],
    extra(p, o, t) { for (const [x, y, w] of [[8, 50, 5], [18, 54, 7], [31, 51, 4], [40, 55, 8], [52, 50, 5]]) { p('#ff5a18', o + x, t + y, w); p('#ffd060', o + x + 1, t + y, 2); } p(OUTLINE, o + 57, t + 30, 13, 11); p('#4a4052', o + 58, t + 31, 11, 9); p('#ff5a18', o + 64, t + 34, 3, 2); p('#ffd060', o + 65, t + 34); p('#ff8a2a', o + 66, t + 38, 4, 2); p('#8a7a90', o + 56, t + 27, 3, 5); p('#8a7a90', o + 62, t + 26, 3, 5); for (const x of [11, 31, 50]) { p('#ff8a2a', o + x, 0, 4, 3); p('#ffe07a', o + x + 1, 1, 2, 2); } } },
];
const emperorShipArts = [];
const emperorShip = n => emperorShipArts[n] ||= drawShipSide(EMPEROR_SHIPS[n], SHIPS.length - 1);

// ---------- Seekönige: jeder Name hat sein eigenes Aussehen ----------
// colors: dunkel, mittel, hell, Bauch, Flosse. Das Bild schaut nach rechts. pose(3) = brüllt.
const SEA_KING_LOOKS = {
  'Longneck Sea King': { colors: ['#0f3b46', '#1f7f86', '#4cc0ac', '#e2f4c8', '#f0a04a'], neck: 1.25 },
  'Horned Sea King': { colors: ['#3a1230', '#8a2f5a', '#c85a80', '#ffdcc0', '#ffce4a'], horns: true },
  'Striped Sea King': { colors: ['#14224e', '#2f5fc0', '#ffd45c', '#eef4ff', '#e2543c'], stripes: true },
  'Old One-Eye': { colors: ['#23282e', '#5c6a70', '#8fa0a0', '#d8d4c0', '#7a3a34'], old: true },
  'Moss-Backed Sea King': { colors: ['#1a3216', '#4a6a34', '#7d9a4a', '#dfe2a8', '#3f9a4a'], moss: true },
};
const SEA_KING_W = 108, SEA_KING_H = 92;
function drawSeaKing({ colors: [dark, mid, light, belly, fin], neck = 1, horns, stripes, old, moss }, beat, roar) {
  return sprite(p => {
    const disc = (c, x, y, r) => { for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); p(c, Math.round(x) - w, Math.round(y) + dy, w * 2 + 1); } };
    const base = SEA_KING_H + 4, coil = (cx, r, thick) => {
      const path = Array.from({ length: 31 }, (_, a) => { const t = Math.PI * a / 30; return [cx - Math.cos(t) * r, base - Math.sin(t) * r * 1.25 + beat, a]; });
      for (const [x, y, a] of path) if (a % 5 === 2) for (let s = 0; s < 6; s++) p(s < 4 ? fin : dark, Math.round(x + (x - cx) / r * (thick + s) * .8) - 1, Math.round(y - thick - s * .8), 3, 2);
      for (const [x, y] of path) disc(dark, x, y, thick + 1);
      for (const [x, y, a] of path) disc(stripes && a % 6 < 2 ? light : mid, x, y, thick - 1);
      for (const [x, y, a] of path) { p(belly, Math.round(x - (x - cx) / r * (thick - 3)) - 1, Math.round(y + (thick - 4) * .7), 3, 2); if (a % 3 === 0) p(light, Math.round(x + (x - cx) / r * (thick - 3)) - 1, Math.round(y - thick + 2), 3, 2); }
      if (moss) for (const [x, y, a] of path) if (a > 7 && a < 23) { p('#5fb04a', Math.round(x) - 2, Math.round(y - thick - 1), 5, 4); if (a % 4 === 0) p('#a4d86a', Math.round(x) - 1, Math.round(y - thick - 3), 2, 3); if (a === 15) { p('#5a3418', Math.round(x), Math.round(y - thick - 9), 2, 8); disc('#2f7a3a', x + 1, y - thick - 11, 5); disc('#5fb04a', x, y - thick - 12, 3); } }
    };
    coil(16, 11, 7); coil(42, 15, 9);
    // Hals
    const top = Math.round(30 / neck), sway = y => 70 + Math.sin(y / 13 + beat * .5) * 5 - (y < 45 ? (45 - y) * .12 : 0);
    for (let y = SEA_KING_H; y >= top; y--) { const w = 9 + Math.round((y - top) / 16); if (y % 9 < 5) { const s = 5 - Math.abs(y % 9 - 2) * 2; p(dark, Math.round(sway(y)) - w - s - 1, y, s + 2); p(fin, Math.round(sway(y)) - w - s, y, s); } }
    for (let y = SEA_KING_H; y >= top; y--) {
      const x = Math.round(sway(y)), w = 9 + Math.round((y - top) / 16);
      p(dark, x - w - 1, y, w * 2 + 3); p(stripes && y % 11 < 4 ? light : mid, x - w, y, w * 2 - 4); p(light, x - w + 1, y, 2); p(belly, x + w - 6, y, 7); if (y % 4 === 0) p(dark, x + w - 6, y, 7);
      if (y % 7 === 3) p(dark, x - w + 5 + y % 3, y, 3);
      if (moss && y % 13 < 7) p('#5fb04a', x - w - 1, y, 5 + y % 3);
      if (old && y % 17 === 5) { p('#d8d4c0', x - 3, y, 4, 3); p('#8a8674', x - 2, y + 1, 2); }
    }
    // Kopf: Kiefer, Schädel, Auge
    const hx = Math.round(sway(top)) - 11, hy = top - 18, jaw = roar ? 9 : 2;
    for (let n = 0; n < 5; n++) { p(dark, hx - 8 + n, hy + 3 + n * 3, 10, 5); p(fin, hx - 7 + n, hy + 4 + n * 3, 9, 2); }      // Kragen
    if (roar) { p(dark, hx + 10, hy + 12, 24, 10); p('#7a1a28', hx + 12, hy + 13, 21, 9); p('#e0607a', hx + 14, hy + 18, 13, 3); }
    p(dark, hx + 6, hy + 15 + jaw, 28, 8); p(belly, hx + 7, hy + 16 + jaw, 26, 5); p(mid, hx + 7, hy + 20 + jaw, 24, 1);
    p(dark, hx, hy + 1, 24, 19); p(dark, hx + 20, hy + 5, 18, 12); p(mid, hx + 1, hy + 2, 22, 17); p(mid, hx + 20, hy + 6, 17, 10); p(light, hx + 3, hy + 2, 18, 3); p(light, hx + 22, hy + 6, 13, 2); p(dark, hx + 33, hy + 8, 2, 2);
    if (stripes) for (const x of [4, 10, 25, 31]) p(light, hx + x, hy + 2 + (x > 20 ? 4 : 0), 3, 9);
    for (const x of [21, 26, 31, 35]) { p('#ffffff', hx + x, hy + 15, 3, roar ? 6 : 4); p('#c8ccd4', hx + x + 2, hy + 15, 1, roar ? 5 : 3); }
    if (roar) for (const x of [16, 22, 28]) p('#ffffff', hx + x, hy + 12 + jaw, 3, 4);
    if (old) { p('#c85a50', hx + 14, hy + 3, 2, 12); p('#8a2a24', hx + 16, hy + 5, 1, 9); p('#d8d4c0', hx + 11, hy + 9, 8, 2); p('#a8733c', hx - 6, hy - 6, 2, 16); p('#c4ccd6', hx - 8, hy - 9, 6, 4); }      // Narbe und alter Speer
    else { p(dark, hx + 11, hy + 5, 9, 8); p(roar ? '#ff5a3a' : '#ffe14d', hx + 12, hy + 7, 7, 5); p('#ffffff', hx + 12, hy + 7, 2, 2); p('#1a1014', hx + 16, hy + 7, 2, 5); p(dark, hx + 10, hy + 4, 10, 2); }
    if (horns) for (let n = 0; n < 14; n++) { const w = Math.max(2, 5 - (n >> 2)); p(dark, hx + 3 - n, hy - n, w + 2, 3); p('#f1e8d0', hx + 4 - n, hy - n, w, 2); p(dark, hx + 16 - n, hy - n, w + 2, 3); p('#f1e8d0', hx + 17 - n, hy - n, w, 2); }
    else if (moss) { p('#5fb04a', hx + 1, hy - 1, 18, 4); for (const x of [2, 7, 12, 16]) p('#a4d86a', hx + x, hy - 3, 2, 4); }
    else for (let n = 0; n < 4; n++) { p(dark, hx + 1 + n * 5, hy - 5 + n, 5, 7); p(fin, hx + 2 + n * 5, hy - 4 + n, 3, 6); }
  }, SEA_KING_W, SEA_KING_H);
}
const seaKingArts = {};
function seaKingArt(name) {
  return seaKingArts[name] ||= (() => {
    const look = SEA_KING_LOOKS[name] || SEA_KING_LOOKS['Longneck Sea King'], art = drawSeaKing(look, 0, false), poses = {};
    art.pose = (mood, beat) => (mood !== 3 && !beat ? art : poses[mood === 3 ? beat + 2 : beat] ||= drawSeaKing(look, beat, mood === 3));
    return art;
  })();
}
