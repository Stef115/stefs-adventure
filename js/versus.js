// ---------- Fenster vor dem Kampf: Bild des Gegners, beide Seiten mit ihrer ATK, Gewinnchance und was auf dem Spiel steht ----------
const VERSUS_W = 196, VERSUS_H = 84, VERSUS_HORIZON = 44;      // wird doppelt so groß angezeigt

// Marinebasis: weiße Mauern, zwei Türme, Leuchtfeuer auf dem Hauptturm, Kanonen über dem Tor. (x, y) ist unten in der Mitte.
function versusMarineBase(p, x, y) {
  const wall = ['#ffffff', '#e6eef8', '#b4c6dc'], roof = (cx, top, w) => { for (let n = 0; n < 5; n++) p(n ? '#2f55c4' : '#6f95f5', cx - Math.round(w * (n + 1) / 10), top + n, Math.round(w * (n + 1) / 5)); p('#1b327c', cx - w / 2, top + 5, w); };
  const slit = (cx, cy) => { p('#1b2c50', cx, cy, 2, 4); p('#ffd982', cx, cy + 1, 2, 2); };
  // Hauptturm
  block(p, wall, x - 9, y, 18, 38); p('#2f55c4', x - 11, y - 31, 22, 2); p('#1b327c', x - 11, y - 29, 22);
  for (let n = -11; n <= 9; n += 4) p('#ffffff', x + n, y - 40, 2, 3);
  p('#c9d7e8', x - 11, y - 38, 22, 2); p('#ffffff', x - 11, y - 38, 22);
  block(p, wall, x - 5, y - 38, 10, 7); p('#ffe9a0', x - 3, y - 43, 6, 4); roof(x, y - 50, 14);
  stamp(p, '#2443a3', x - 7, y - 26, ['##.........##', '.###.....###.', '...##.#.##...', '....#####....', '......#......']);      // Möwe
  slit(x - 6, y - 19); slit(x + 4, y - 19);
  // Seitentürme und Mauer
  for (const side of [-1, 1]) {
    const cx = x + side * 34;
    block(p, wall, cx - 6, y, 12, 25); roof(cx, y - 31, 16); slit(cx - 1, y - 20); slit(cx - 1, y - 11);
    p('#5a4630', cx, y - 39, 1, 8); p('#ffffff', cx + 1, y - 39, 9, 5); p('#2f55c4', cx + 1, y - 39, 9); p('#2f55c4', cx + 3, y - 37, 1); p('#2f55c4', cx + 7, y - 37, 1); p('#2f55c4', cx + 4, y - 36, 3);
  }
  block(p, wall, x - 28, y, 56, 14);
  for (let n = -28; n <= 24; n += 5) p('#ffffff', x + n, y - 17, 3, 3);
  for (let n = -26; n < 26; n += 6) for (const [dy, shift] of [[4, 0], [8, 3]]) p('#cfdbea', x + n + shift, y - dy, 3);
  p('#2f55c4', x - 28, y - 13, 56);
  // Tor und Kanonen
  p('#8aa0bd', x - 7, y - 11, 14, 12); p('#1b2c50', x - 5, y - 9, 10, 10); for (let n = -4; n <= 4; n += 3) p('#5f7aa8', x + n, y - 9, 1, 10); p('#5f7aa8', x - 5, y - 5, 10);
  for (const side of [-1, 1]) { const cx = x + side * 18; p('#0d1420', cx - 3, y - 9, 6, 5); p('#23252c', cx - (side < 0 ? 7 : 1), y - 8, 8, 3); p('#6a7080', cx - (side < 0 ? 7 : 1), y - 8, 8); }
}
// Von Piraten eingenommen: Palisade, ein Turm mit ihrer Flagge, Zelte und Feuer
function versusPirateCamp(p, x, y, flag = ['#1a1a22', '#f4ecdf']) {
  const wood = ['#8f6238', '#6d472a', '#432a1a'];
  for (const [cx, w] of [[x + 30, 20], [x - 32, 18]]) for (let n = 0; n < 13; n++) { const half = Math.round(w / 2 * (n + 1) / 13); p('#c9b48a', cx - half, y - 14 + n, half); p('#8f7a55', cx, y - 14 + n, half); if (n > 5) p('#2a1a10', cx - Math.round((n - 5) / 2), y - 14 + n, n - 5); }
  block(p, wood, x - 9, y, 18, 32); for (let n = 4; n < 32; n += 4) p('#4f331f', x - 9, y - n, 18);
  p('#2a1a10', x - 13, y - 35, 26, 3); for (let n = -13; n <= 10; n += 5) p('#2a1a10', x + n, y - 38, 3, 3);
  p('#140b09', x - 4, y - 10, 8, 11); p('#ffb52e', x - 6, y - 22, 3, 4); p('#ffb52e', x + 3, y - 22, 3, 4);
  p('#3a2415', x, y - 56, 2, 19); p(flag[0], x + 2, y - 56, 19, 13); stamp(p, flag[1], x + 8, y - 53, SKULL);
  for (let n = -44; n <= 42; n += 4) { if (n > -7 && n < 5) continue; const high = 9 + (n * 7 & 3); p(wood[1], x + n, y - high + 2, 3, high); p(wood[0], x + n, y - high + 2, 1, high); p(wood[2], x + n + 1, y - high + 1); }
  p('#432a1a', x - 22, y + 5, 9); p('#e2501c', x - 21, y + 1, 7, 4); p('#ffb52e', x - 20, y - 1, 5, 5); p('#fff0a8', x - 18, y + 1, 2, 3);
}
// Eigene Insel: ein paar Häuser unter der eigenen Flagge
function versusVillage(p, x, y) {
  for (const [dx, w, high, roof] of [[-30, 18, 11, '#c8503c'], [-6, 20, 15, '#d98a34'], [20, 18, 11, '#b8463a']]) {
    block(p, ['#fff3d8', '#ecd9b0', '#c2a878'], x + dx, y, w, high);
    for (let n = 0; n < 8; n++) p(n ? roof : '#ffb58a', x + dx - 2 + (7 - n), y - high - 7 + n, w + 4 - (7 - n) * 2);
    p('#5a3a20', x + dx + w / 2 - 2, y - 6, 4, 7); p('#ffd982', x + dx + 2, y - 7, 3, 3); p('#ffd982', x + dx + w - 5, y - 7, 3, 3);
  }
}

// Bild der Begegnung. Nur ein stehendes Bild: es soll zeigen, wer da wartet, nicht ablenken.
function versusPicture(place) {
  const canvas = makeCanvas(VERSUS_W, VERSUS_H), g = canvas.getContext('2d'), kind = tuned('sceneKind', waterKind(place.x, place.y) || 'grand', place);
  canvas.className = 'versusPicture';
  canvas.setAttribute('aria-hidden', 'true');
  g.imageSmoothingEnabled = false;
  drawScenery(g, scenery(tuned('sceneMood', isEmperor(place) || place.dread ? 'dread' : skyMood(), place), kind, VERSUS_W, VERSUS_H, VERSUS_HORIZON), 0, 0);
  if (place.crew) {                  // auf See: ihr Schiff, groß im Bild
    const ship = shipArts[tuned('shipOwner', isMarine(place) ? 'marines' : 'pirates', place)][place.level].side, scale = Math.min(1.25, (VERSUS_H - 6) / ship.height, 150 / ship.width);
    const w = Math.round(ship.width * scale), h = Math.round(ship.height * scale), x = Math.round((VERSUS_W - w) / 2), y = VERSUS_H - 8 - h;
    g.drawImage(ship, x, y, w, h);
    sprite(p => { for (let n = 0; n < w; n += 3) p(n % 2 ? '#ffffff' : '#d5ecfa', x + n, VERSUS_H - 10 + (n * 5 & 3), 4, 1); }, VERSUS_W, VERSUS_H, g);
    return canvas;
  }
  const land = islandLandscape(place), look = BIOMES[land] || BIOMES.tropical, random = seeded(hashText(place.name + ' versus')), cx = VERSUS_W / 2, base = 61;
  sprite(p => {
    // Strand mit Brandung, darauf die grüne Kuppe, auf der gebaut ist
    for (let x = 8; x < VERSUS_W - 8; x++) {
      const u = Math.abs((x - cx) / (cx - 8)), beach = Math.round(Math.sqrt(1 - u * u) * 13), hill = u < .84 ? Math.round(Math.sqrt(1 - (u / .84) ** 2) * 6) : 0;
      p('#e9f8ff', x, base + beach + 1, 1, x % 5 ? 1 : 2);
      p(look.sand[0], x, base - 1, 1, beach + 2); p(look.sand[1], x, base + Math.round(beach * .6), 1, Math.ceil(beach * .4) + 1);
      if (hill) { p(look.side, x, base - 3, 1, hill + 3); p(look.ground[1], x, base - 4 - (hill >> 2), 1, hill + 3); p(look.ground[2], x, base - 4 - (hill >> 2)); if (random() < .2) p(look.ground[0], x, base - 2 + Math.floor(random() * 3), 2); }
    }
    const things = look.plants.filter(id => PLANTS[id]), fx = newEffects(look, []);
    const plantAt = (x, y) => things.length && PLANTS[pickWith(random, things)](p, x, y, random, fx);
    for (const x of [24, 34, 45, 151, 162, 172]) plantAt(x + Math.round(random() * 4 - 2), base - 1);
    if (isEmperor(place)) return;
    if (place.own) versusVillage(p, cx, base); else if (isMarine(place)) versusMarineBase(p, cx, base);
    else versusPirateCamp(p, cx, base, EMPIRE_LOOKS[place.realm] && [EMPIRE_LOOKS[place.realm].color, EMPIRE_LOOKS[place.realm].ink]);
    for (const x of [38, 158]) plantAt(x, base + 6);
  }, VERSUS_W, VERSUS_H, g);
  if (isEmperor(place)) {            // seine Festung von der Karte, doppelt so groß
    const fort = sprite(p => EMPEROR_FORTS[emperorNumber(place)](p, 26, 34, random, newEffects(look, [])), 52, 38);
    g.drawImage(fort, cx - 52, base - 68 + 2, 104, 76);
  }
  if (place.own) {                   // die Angreifer liegen schon vor dem Strand
    const ship = shipArts[isMarine(place) ? 'marines' : 'pirates'][0].side;
    g.drawImage(ship, 4, VERSUS_H - 4 - ship.height);
  }
  return canvas;
}

// Meerestiere und andere große Wesen: sie ragen vor Himmel und Meer aus dem Wasser
const MONSTER_W = 276, MONSTER_H = 112;
function monsterPicture(place) {
  const canvas = makeCanvas(MONSTER_W, MONSTER_H), g = canvas.getContext('2d'), { art } = place;
  canvas.className = 'versusPicture';
  canvas.setAttribute('aria-hidden', 'true');
  g.imageSmoothingEnabled = false;
  drawScenery(g, scenery(tuned('sceneMood', skyMood(), place), tuned('sceneKind', waterKind(place.x, place.y) || 'grand', place), MONSTER_W, MONSTER_H, 58), 0, 0);
  const scale = Math.min(1, (MONSTER_H - 10) / art.height), w = Math.round(art.width * scale), h = Math.round(art.height * scale), x = Math.round((MONSTER_W - w) / 2), line = MONSTER_H - 9;
  g.drawImage(art, x, line - h, w, h);
  sprite(p => { for (let n = -8; n < w + 8; n += 3) p(n % 2 ? '#ffffff' : '#d5ecfa', x + n, line - 1 + (n * 5 & 3), 4, 1); }, MONSTER_W, MONSTER_H, g);
  return canvas;
}

const versusSide = (label, atk, note, className) => {
  const side = element('div', className);
  side.append(element('div', 'versusName', label), element('b', '', atk.toLocaleString('en-US')), element('span', '', ' ATK'));
  if (note) side.append(element('div', 'versusNote', note));
  return side;
};
const versusRules = notes => notes.filter(Boolean).map(note => element('p', 'versusRule', note));
const versusSides = (ours, theirs, { name = 'Their crew', oursNote = '', theirsNote = '' } = {}) => {
  const sides = element('div', 'versusSides');
  sides.append(versusSide('Your crew', ours, oursNote, 'ours'), element('div', 'versusVs', 'VS'), versusSide(name, theirs, theirsNote, 'theirs'));
  return sides;
};
// chance von 0 bis 1. shown: eigener Text statt der gerundeten Zahl
function versusOdds(chance, label = `Your chance to win${Math.round(chance * 100) < 100 ? ' a quick battle' : ''}`, shown = `${Math.round(chance * 100)}%`) {
  const percent = Math.round(chance * 100), odds = element('div', `versusOdds ${percent >= 70 ? 'good' : percent >= 40 ? 'even' : 'bad'}`), line = element('div', 'versusChance'), bar = element('div', 'versusBar'), fill = element('div');
  line.append(element('span', '', label), element('b', '', shown));
  fill.style.width = `${percent}%`;
  bar.append(fill);
  odds.append(line, bar);
  return odds;
}
// win und loss: { berry: Betrag, head: Zeile in Farbe, texts: [kleine Zeilen] }
function versusStakes(win, loss) {
  const stakes = element('div', 'versusStakes');
  stakes.append(...[[win, 'stakeWin', 'If you win', '+', 'berry'], [loss, 'stakeLoss', 'If you lose', '-', 'versusOver']].map(([{ berry, head, texts = [] }, className, title, sign, color]) => {
    const box = element('div', className);
    box.append(element('b', '', title), ...(berry ? [element('div', color, sign + formatBerry(berry))] : []), ...(head ? [element('div', color, head)] : []), ...texts.filter(Boolean).map(text => element('p', '', text)));
    return box;
  }));
  return stakes;
}
// Niederlage, die nur einen Teil des Geldes kostet
const tollStake = (share, ...texts) => { const berry = roundBerry(berryLost(game.berry * share)); return { berry, head: berry ? '' : 'No Berry to lose', texts: [`${Math.round(berryLost(share * 100))}% of your Berry. Nobody dies.`, ...texts] }; };

const SAFE_STAKE = { texts: ['You cannot lose this one.'] };

// intro: ein Satz, wer das ist · extra: weitere Kästen wie die Eigenheit des Gegners
function versusView(place, { intro = '', extra, notes = [] } = {}) {
  const enemy = piratesAt(place), ours = attackAtk(place), chance = battleChance(place), view = element('div', 'versus'), warning = lossWarning(place, chance).trim();
  let loss = SAFE_STAKE;
  if (warning && isDeadly(place) && !rescueBy()) loss = { head: 'Game over!', texts: ['This is not the four oceans anymore.'] };
  else if (warning) {
    const berry = place.bearer && place.crew ? roundBerry(berryLost(game.berry * BEARER_TOLL)) : berryLost(), rest = warning.replace(/^Lose and /, '');
    loss = { berry, head: berry ? '' : 'No Berry to lose', texts: [rest[0].toUpperCase() + rest.slice(1)] };
  }
  view.append(versusPicture(place), ...(intro ? [element('p', 'versusIntro', intro)] : []),
    versusSides(ours, defenseAtk(place), { oursNote: ours > crewAtk() ? `with ${yourDivisions()}` : '', theirsNote: place.crew || place.own || isEmperor(place) ? '' : `+${Math.round(HOME_ADVANTAGE * 100)}% home advantage` }),
    ...versusRules(notes), versusOdds(chance), versusStakes({ berry: enemy.berry, texts: enemy.berry ? [] : ['No money, but your crew grows stronger.'] }, loss), ...(extra ? [extra] : []));
  return view;
}
