// ---------- Krieg der Kaiser: jeder besitzt mehrere Inseln der New World ----------
// island.realm = Nummer des Kaisers (wie in EMPERORS), dem ein Außenposten zusteht. Er verliert ihn, solange dort die Flagge des Spielers weht
// (auch während eines Angriffs), niemand wohnt oder die Marine sitzt. Ziehen wieder Piraten ein, gehört er ihm von selbst wieder.
// island.bequest = true: hat er von einem gestürzten Kaiser geerbt. Alles andere wird daraus berechnet, siehe updateEmpires.
// Beim Kaiser selbst: enemy.strength in Prozent und enemy.base = ATK seiner Leute bei 100 %.
const OUTPOST_LOSS = 10;             // so viel Prozent schwächer macht jeder verlorene Außenposten ...
const OUTPOST_HERITAGE = 5, HERITAGE_MAX = 15;       // ... und so viel stärker jeder geerbte, höchstens aber um 15
const WEAKEST_EMPEROR = 70;          // schwächer wird keiner. Bei 5 bis 6 Außenposten reichen also 3, bei einem Erben bis zu 5
// Ein Kaiser kämpft mindestens mit diesem Anteil der ATK des Spielers, sonst wäre er für eine sehr starke Crew kein Kampf mehr.
// Je 10 % Schwächung sinkt der Anteil um 3 Punkte: von 65 % (mit allen Außenposten) auf 56 %. So lohnen sich Außenposten immer.
const EMPEROR_SHARE = 65, EMPEROR_SHARE_LOSS = .3;
// Farbe und Zeichen je Kaiser, das Zeichen unterscheidet sie auch ohne Farben
const EMPIRE_LOOKS = [
  { color: '#ffb3c7', ink: '#7a1f3d', sign: ['..#..', '.###.', '#####', '.###.', '..#..'] },      // Raute
  { color: '#c3e02f', ink: '#36480a', sign: ['..#..', '..#..', '.###.', '.###.', '#####'] },      // Dreieck
  { color: '#a55a1c', ink: '#ffe2b0', sign: ['#####', '#...#', '#...#', '#...#', '#####'] },      // Rahmen
  { color: '#17151c', ink: '#ffc93c', sign: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'] },      // Kreuz
];

// ---------- Regeln ----------
const inNewWorld = island => islandArea(island) === 'newWorld';
const emperorAt = island => island.emperorDue ?? (isEmperor(island) ? EMPERORS.findIndex(e => e.name === island.enemy.crew[0].name) : -1);
const seatOf = (emperor, islands = game.islands) => islands.find(i => emperorAt(i) === emperor);        // undefined = gestürzt
const livingEmperors = (islands = game.islands) => EMPERORS.map((_, n) => n).filter(n => seatOf(n, islands));
const isOccupiedByPirates = island => !!island.enemy && !island.own && !isMarine(island) && emperorAt(island) < 0;
const seatDistance = (island, seat) => Math.hypot(island.x - seat.x, island.y - seat.y);
const nearestEmperor = (island, islands) => livingEmperors(islands).sort((a, b) => seatDistance(island, seatOf(a, islands)) - seatDistance(island, seatOf(b, islands)))[0];

function empireOf(emperor, islands = game.islands) {
  const outposts = islands.filter(i => i.realm === emperor), held = outposts.filter(isOccupiedByPirates);
  const lost = outposts.length - held.length, inherited = outposts.filter(i => i.bequest).length;
  const strength = Math.max(WEAKEST_EMPEROR, 100 + Math.min(HERITAGE_MAX, inherited * OUTPOST_HERITAGE) - lost * OUTPOST_LOSS);
  return { outposts, held, lost, inherited, strength };
}

// In Prozent der ATK, mit der man ihn angreift
const emperorShare = ({ enemy }) => Math.round(EMPEROR_SHARE + ((enemy.strength ?? 100) - 100) * EMPEROR_SHARE_LOSS);
tune('defense', (atk, place) => isEmperor(place) ? Math.max(atk, Math.round(attackAtk(place) * emperorShare(place) / 100)) : atk);
const shareText = place => `An Emperor always fights with at least ${emperorShare(place)}% of your ATK.`;
tune('battleText', (text, place) => isEmperor(place) ? `${text}${shareText(place)} ` : text);

// Verteilt alle Inseln außer den Marinebasen: jeder Kaiser bekommt gleich viele (höchstens eine mehr), möglichst nah an seinem Sitz.
// Bei alten Spielständen zählen Inseln des Spielers als schon verloren.
function foundEmpires(islands) {
  const emperors = livingEmperors(islands), seats = emperors.map(n => seatOf(n, islands));
  const free = islands.filter(i => inNewWorld(i) && !i.red && !(isMarine(i) && !i.own));
  for (const island of islands) { delete island.realm; delete island.bequest; }
  if (!seats.length) return;
  free.forEach((island, n) => { island.realm = n % seats.length; });
  // tauschen, solange es die Wege zu den Sitzen verkürzt
  const far = (island, seat) => seatDistance(island, seats[seat]) ** 2;
  for (let better = true; better;) {
    better = false;
    for (const a of free) for (const b of free) {
      if (far(a, b.realm) + far(b, a.realm) >= far(a, a.realm) + far(b, b.realm) - 1e-6) continue;
      [a.realm, b.realm] = [b.realm, a.realm];
      better = true;
    }
  }
  for (const island of free) island.realm = emperors[island.realm];
}

// Rechnet die Leute des Kaisers um. So stimmen Chance, Anzeige, Kopfgeld und gelernte ATK von selbst überein.
function setStrength(enemy, strength) {
  const { crew } = enemy, [chief, ...others] = crew, times = 2 ** chief.haki.length;
  enemy.base ||= crew.map(member => member.atk);
  if (strength < (enemy.strength ?? 100)) delete enemy.lostAtk;      // geschwächt nimmt er eine neue Herausforderung an
  enemy.strength = strength;
  crew.forEach((member, n) => { member.atk = enemy.base[n]; });
  const total = sumAtk(crew) * strength / 100, extra = fullAtk(chief) - chief.atk * times;       // extra: Frucht und Waffe bleiben gleich
  for (const member of others) member.atk = Math.max(1, Math.round(member.atk * strength / 100));
  chief.atk = Math.max(1, Math.round((total - extra - sumAtk(others)) / times));
}

// Bringt alles auf den aktuellen Stand. Gibt zurück, wessen Stärke sich geändert hat und wie viele Außenposten vererbt wurden.
function updateEmpires(islands) {
  const living = livingEmperors(islands), changed = [];
  let heritage = 0;
  for (const island of islands) {
    if (island.realm !== undefined && !living.includes(island.realm)) {
      const heir = isOccupiedByPirates(island) ? nearestEmperor(island, islands) : undefined;
      delete island.realm;
      delete island.bequest;
      if (heir !== undefined) { island.realm = heir; island.bequest = true; heritage++; }
    } else if (island.realm === undefined && living.length && inNewWorld(island) && isOccupiedByPirates(island)) island.realm = nearestEmperor(island, islands);
  }
  for (const n of living) {
    const { enemy } = seatOf(n, islands), { strength } = empireOf(n, islands);
    if (enemy?.faction !== 'emperor' || enemy.strength === strength) continue;
    if ((enemy.strength ?? 100) !== strength) changed.push(n);
    setStrength(enemy, strength);
  }
  return { changed, heritage };
}

on('game', g => {
  if (!g.empires) { foundEmpires(g.islands); g.empires = true; }
  updateEmpires(g.islands);
});
saveChecks.push((g, { num, list }) => g.islands.every(({ realm, bequest, enemy }) =>
  (realm === undefined || !!EMPERORS[realm] && Number.isInteger(realm)) && (bequest === undefined || bequest === true)
  && (enemy?.base === undefined || list(enemy.base) && enemy.base.length === enemy.crew.length && enemy.base.every(num))
  && (enemy?.strength === undefined || num(enemy.strength))));

// ---------- Texte ----------
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const emperorAtk = n => { const seat = seatOf(n); return isEmperor(seat) ? defenseAtk(seat) : Math.round(EMPERORS[n].atk * empireOf(n).strength / 100); };
const emperorPower = n => `${emperorAtk(n).toLocaleString('en-US')} ATK (${empireOf(n).strength}%)`;
function empireReason(n) {
  const { outposts, lost, inherited } = empireOf(n);
  const reasons = [lost ? `lost ${lost} of ${plural(outposts.length, 'outpost')}` : outposts.length ? `holds all ${plural(outposts.length, 'outpost')}` : 'has no outposts', inherited && `inherited ${inherited}`];
  return reasons.filter(Boolean).join(', ');
}
// Wer erbt, wenn dieser Kaiser jetzt fällt?
function heirsText(n) {
  const { held } = empireOf(n), others = livingEmperors().filter(e => e !== n), counts = {};
  if (!others.length || !held.length) return '';
  for (const island of held) {
    const [heir] = others.sort((a, b) => seatDistance(island, seatOf(a)) - seatDistance(island, seatOf(b)));
    counts[heir] = (counts[heir] || 0) + 1;
  }
  return `If this Emperor falls now, others inherit the outposts and grow stronger: ${Object.keys(counts).map(e => `${EMPERORS[e].name} ${counts[e]}`).join(', ')}.`;
}

// ---------- Kräfteverhältnis ändert sich: im Siegfenster oder als kurze Meldung ----------
let empireNews = { changed: [], heritage: 0 };
function refreshEmpires() {
  const { changed, heritage } = updateEmpires(game.islands);
  if (!changed.length && !heritage) return;
  empireNews = { changed: [...new Set([...empireNews.changed, ...changed])], heritage: empireNews.heritage + heritage };
  unsaved = true;
  drawMiniBase();
  if (shownPlace) showPlace(shownPlace);
}
function takeNews() {
  const lines = empireNews.changed.filter(n => seatOf(n)).map(n => `${EMPERORS[n].name} now has ${emperorPower(n)}: ${empireReason(n)}.`), { heritage } = empireNews;
  empireNews = { changed: [], heritage: 0 };
  return { lines, heritage };
}
on('start', () => { empireNews = { changed: [], heritage: 0 }; });
on('deal', refreshEmpires);
on('crown', refreshEmpires);
on('win', ({ enemy, view }) => {
  const { lines, heritage } = takeNews();
  if (enemy.faction === 'emperor') playSound('emperorFall', 1.5);
  if (enemy.faction === 'emperor') lines.unshift(!livingEmperors().length ? 'The last Emperor has fallen! Nobody rules the New World anymore.'
    : `${enemy.crew[0].name} has fallen!${heritage ? ` The other Emperors take over ${plural(heritage, 'outpost')}.` : ' There is nothing left to inherit.'}`);
  view.append(...lines.map(line => element('p', 'fresh', line)));
});
on('idle', () => {
  if (!empireNews.changed.length) return empireNews.heritage = 0;
  showToast(takeNews().lines.join(' '), 7000);
});

// ---------- Inselfenster ----------
function empireSign(n) {
  const sign = copyCanvas(empireArt[n].mini, 'empireSign');
  sign.setAttribute('aria-hidden', 'true');
  return sign;
}
function empireLine(n, className, text) {
  const line = element('p', className, text);
  line.prepend(portrait({ name: EMPERORS[n].name }), empireSign(n), ' ');
  return line;
}
on('place', place => {
  const n = place.crew || !place.enemy || place.own ? -1 : emperorAt(place), owner = n < 0 && !place.crew && isOccupiedByPirates(place) ? place.realm : undefined;
  if (owner !== undefined) {
    const weakest = empireOf(owner).strength === WEAKEST_EMPEROR;
    $('placeLabel').textContent = 'Outpost of an Emperor';
    $('placeInfo').firstChild.after(empireLine(owner, '', `Outpost of ${EMPERORS[owner].name}: ${emperorPower(owner)}. ${weakest ? 'This Emperor cannot get any weaker.' : 'Take it to weaken this Emperor!'}`));
  } else if (n >= 0 && isEmperor(place)) {
    const heirs = heirsText(n), others = livingEmperors().filter(e => e !== n);
    $('placeInfo').firstChild.after(
      empireLine(n, '', `${EMPERORS[n].name}: ${emperorPower(n)}, ${empireReason(n)}.`),
      element('p', 'label', `${shareText(place)}${empireOf(n).strength > WEAKEST_EMPEROR ? ' Every outpost you take lowers this.' : ''}`),
      ...(heirs ? [element('p', 'label', heirs)] : []),
      ...(others.length ? [element('p', 'label', 'The other Emperors:'), ...others.map(e => empireLine(e, '', `${EMPERORS[e].name}: ${emperorPower(e)}`))] : []));
  }
});
tune('rematchText', (text, foe) => foe.faction === 'emperor' && foe.strength > WEAKEST_EMPEROR && empireOf(EMPERORS.findIndex(e => e.name === foe.crew[0].name)).held.length
  ? `${text} Or take one of their outposts: a weakened Emperor fights you again at once.` : text);
tune('newWorldText', text => text + '\nMost pirates here serve an Emperor. Take their outposts to weaken that Emperor. When an Emperor falls, the others inherit the outposts that are left and grow stronger.');

// ---------- Karte und Minikarte ----------
const empireArt = EMPIRE_LOOKS.map(({ color, ink, sign }) => {
  const paint = (w, h, draw) => { const c = makeCanvas(w, h); draw(c.getContext('2d')); return c; };
  const stampSign = (g, x, y, size, fill) => { g.fillStyle = fill; sign.forEach((row, r) => [...row].forEach((dot, c) => { if (dot === '#') g.fillRect(x + c * size, y + r * size, size, size); })); };
  return {
    // Minikarte: ein Feld in der Farbe des Reichs mit seinem Zeichen, der Sitz bekommt dazu einen lila Rahmen
    mini: paint(7, 7, g => { g.fillStyle = color; g.fillRect(0, 0, 7, 7); stampSign(g, 1, 1, 1, ink); }),
    // Karte: hängendes Banner an einem Mast
    banner: paint(18, 32, g => {
      g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 3, 32);
      g.fillRect(2, 1, 16, 19);
      g.fillStyle = color; g.fillRect(3, 2, 14, 17);
      stampSign(g, 5, 5, 2, ink);
    }),
  };
});
const empireIslands = () => game.islands.flatMap(i => {
  const n = isEmperor(i) ? emperorAt(i) : isOccupiedByPirates(i) ? i.realm : undefined;
  return n === undefined || n < 0 ? [] : [[i, n]];
});
on('miniBase', g => {
  const seatsFirst = empireIslands().sort(([a], [b]) => isEmperor(b) - isEmperor(a));       // ihr breiter Rahmen soll keinen Nachbarn verdecken
  for (const [island, n] of seatsFirst) {
    const [cx, cy] = islandCenter(island), x = Math.round(cx) - 3, y = Math.round(cy) - 3, edge = isEmperor(island) ? 2 : 1;
    g.fillStyle = edge > 1 ? '#c25bff' : '#e0281e';
    g.fillRect(x - edge, y - edge, 7 + edge * 2, 7 + edge * 2);
    g.drawImage(empireArt[n].mini, x, y);
  }
});
on('drawMap', (g, camX, camY) => {
  for (const [island, n] of empireIslands()) {
    const [tx, ty] = islandTiles(island)[0], x = tx * TILE - camX - 17, y = ty * TILE - camY - 16;
    if (x > -TILE && y > -TILE && x < canvas.width && y < canvas.height) g.drawImage(empireArt[n].banner, x, y);
  }
});
