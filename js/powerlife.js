// ---------- Einzigartige Teufelsfrüchte in der Welt: wer sie trägt, wo sie auftauchen, wie sie erwachen ----------
// Tabelle und Kampfregeln stehen in js/powers.js. Nur Captains von Schiffen und Inseln tragen eine eigene Frucht, dazu kommen alle, die man findet.
// Kaiser und einfache Leute haben nur die Art. person.mastery: Fortschritt bis zum Erwachen. person.awake: true, oder 'new', bis das Fenster dazu zu sehen war.
// Im Inventar: { fruit: Art, power: Schlüssel oder null, known? }. Im Shop: island.fruitPower, sonst wird erst beim Kaufen ausgelost.
// game.powersAround: Früchte, die gerade jemand hat. game.powersLost = [{ id, left }]: ihr Träger ist weg, nach left ms Spielzeit liegen sie in einem Shop.
const POWER_CAPTAINS = { ocean: 3, grand: 5, newWorld: 6 };      // so viele Captains tragen am Anfang höchstens eine, der Rest bleibt für Funde
const NEW_CAPTAIN_POWER = .5, POWERS_KEPT = 8;       // auch neue Schiffe bringen welche mit, solange noch genug für Funde übrig sind
const POWER_RETURN_MS = [3 * 60e3, 6 * 60e3], POWER_RETRY_MS = 20e3;
const MASTERY_WINS = [8, 7, 6];      // so oft muss man mit dem Zug gewinnen, je nach rarity 1 bis 3. Ein Durchlauf hat etwa 15 bis 30 solche Kämpfe ...
const MASTERY_STRENGTH = .5;         // ... gegen mindestens so starke Gegner im Vergleich zur eigenen Crew

// ---------- Wer hat was? ----------
const masteryGoal = ({ power }) => MASTERY_WINS[POWERS[power].rarity - 1];
const powerItems = g => (g.inventory || []).filter(item => item.fruit);
// Bis 0.054 standen Wachen auf den Inseln, js/divisions.js zieht sie erst danach um
// Alle, die zu einem gehören. Wer woanders dient oder wohnt, kommt über tune('ownPeople') dazu, zum Beispiel in der eigenen Stadt (js/ashore.js)
const ownPeople = g => tuned('ownPeople', [...g.crew.members, ...divisionPeople(g), ...g.islands.flatMap(i => i.own?.guards?.members || [])], g);
const strangers = place => [...(place.crew || []), ...(place.enemy?.crew || []), ...(place.people || [])];
// Die vier Ozeane liegen nebeneinander, danach geht es nur vorwärts: Grand Line, New World
const seaLevel = ({ x, y }) => world[key(x, y)] === OCEAN ? 0 : 1 + seaAt(x);
const canReach = (g, place) => seaLevel(place) > seaLevel(g.ship) || seaLevel(place) === seaLevel(g.ship) && (seaLevel(place) > 0 || regionName(place.x, place.y) === regionName(g.ship.x, g.ship.y));
// Was man nie wieder erreicht, zählt nicht mehr: diese Früchte sind wieder frei
function forgetFarPowers(g) {
  for (const place of [...g.ships, ...g.islands]) {
    if (canReach(g, place)) continue;
    for (const person of strangers(place)) delete person.power;
    delete place.fruitPower;
  }
}
// Auch Legenden, die gerade nicht an Bord sind, behalten ihre Frucht, bis man sich wieder trifft
const friendsAway = g => Object.values(g.legends || {}).filter(r => r?.friend && r.person).map(r => r.person);
const powersIn = g => [...ownPeople(g), ...friendsAway(g), ...g.ships.flatMap(strangers), ...g.islands.flatMap(strangers), ...powerItems(g)].map(owner => owner.power)
  .concat(g.islands.map(i => i.fruitPower)).filter(Boolean);
const freePowers = (g, type) => {
  const taken = new Set([...powersIn(g), ...(g.powersLost || []).map(lost => lost.id)]);
  return Object.keys(POWERS).filter(id => !taken.has(id) && (!type || POWERS[id].type === type));
};
// Seltene werden seltener gezogen. null: von dieser Art ist keine mehr übrig
function drawPower(g, type) {
  const free = freePowers(g, type);
  let roll = Math.random() * free.reduce((sum, id) => sum + POWERS[id].rarity, 0);
  return free.find(id => (roll -= POWERS[id].rarity) < 0) || free[0] || null;
}
function givePower(g, person) {
  const id = person.fruit && !person.power && drawPower(g, person.fruit);
  if (id) person.power = id;
}
function namePowerItems(g) {
  for (const item of powerItems(g)) if (item.power === undefined) item.power = drawPower(g, item.fruit);
}
// Neue und alte Spielstände: erst die eigene Crew und das Inventar, dann ein paar Captains
function spreadPowers(g) {
  forgetFarPowers(g);
  const [captain, ...others] = ownPeople(g);
  for (const person of [captain, ...others.sort((a, b) => fullAtk(b) - fullAtk(a))]) givePower(g, person);
  namePowerItems(g);
  const places = [...g.ships, ...g.islands].filter(place => canReach(g, place)), sea = ['ocean', 'grand', 'newWorld'];
  for (const area of sea) {
    const captains = places.filter(place => sea[seaLevel(place)] === area).map(place => place.crew ? place : place.enemy)
      .filter(enemy => enemy && enemy.faction !== 'emperor' && enemy.crew[0].fruit && !enemy.crew[0].legend).map(enemy => enemy.crew[0]);
    for (let n = 0; n < POWER_CAPTAINS[area] && captains.length; n++) givePower(g, captains.splice(randInt(0, captains.length - 1), 1)[0]);
  }
}
on('game', g => {
  // Bis 0.06 kam die Frucht einer Legende, die von Bord ging, trotzdem in einen Shop: dann behält sie nur, wer sie jetzt hat
  for (const person of friendsAway(g)) if (person.power && (powersIn(g).filter(id => id === person.power).length > 1 || g.powersLost?.some(lost => lost.id === person.power))) { delete person.power; delete person.awake; delete person.mastery; person.fruit = null; }
  if (!g.powersAround) { g.powersLost = []; spreadPowers(g); }
  g.powersLost ??= [];
  g.powersAround = [...new Set(powersIn(g))];
});
saveChecks.push((g, { list, num }) => {
  const known = id => typeof id === 'string' && Object.hasOwn(POWERS, id), all = [...powersIn(g), ...g.powersLost.map(lost => lost?.id)];
  const fits = o => (o.power === undefined || o.power === null || known(o.power) && POWERS[o.power].type === o.fruit)
    && (o.mastery === undefined || num(o.mastery) && Number.isInteger(o.mastery)) && (o.awake === undefined || [true, 'new'].includes(o.awake) && !!o.power);
  return list(g.powersAround) && g.powersAround.every(known) && list(g.powersLost) && g.powersLost.every(lost => !!lost && known(lost.id) && Number.isFinite(lost.left))
    && all.every(known) && new Set(all).size === all.length && [...ownPeople(g), ...g.ships.flatMap(strangers), ...g.islands.flatMap(strangers), ...powerItems(g)].every(fits);
});

// Nach jedem Handel und Kampf: neue Früchte bekommen ihren Namen, und wer nicht mehr da ist, gibt seine frei
function sweepPowers() {
  namePowerItems(game);
  forgetFarPowers(game);
  const here = new Set(powersIn(game));
  game.powersLost = game.powersLost.filter(lost => !here.has(lost.id));
  for (const id of game.powersAround) if (!here.has(id) && !game.powersLost.some(lost => lost.id === id)) game.powersLost.push({ id, left: randInt(...POWER_RETURN_MS) });
  game.powersAround = [...here];
}
on('deal', sweepPowers);
tune('newShip', ship => {
  if (ship.crew[0].fruit && Math.random() < NEW_CAPTAIN_POWER && freePowers(game).length > POWERS_KEPT) {
    givePower(game, ship.crew[0]);
    if (ship.crew[0].power) game.powersAround.push(ship.crew[0].power);
  }
  return ship;
});
// Verlorene Früchte tauchen in einem Shop auf, den man schon kennt
on('tick', passed => {
  if (!game.powersLost.length) return;
  for (const lost of game.powersLost) lost.left -= passed;
  const due = game.powersLost.find(lost => lost.left <= 0);
  if (!due) return;
  const here = placeUnderShip(), shops = game.islands.filter(i => i !== here && inMySea(i) && !i.enemy && !i.fruitPrice && i.services?.includes('shop'));
  if (!shops.length) { due.left = POWER_RETRY_MS; return; }
  const island = pick(shops);
  game.powersLost = game.powersLost.filter(lost => lost !== due);
  game.powersAround.push(due.id);
  island.fruitPower = due.id;
  island.fruitPrice = Math.round(randInt(...SHOP_FRUIT_PRICE) / 1000) * 1000;
  unsaved = true;
  playSound('spot');
  drawMiniBase();
  if (shownPlace === island) showPlace(island);
  showToast(`Sailors say a Devil Fruit has turned up in the shop of ${island.name}!`, 7000);
});
tune('shopFruit', (item, island) => {
  const id = island.fruitPower;
  delete island.fruitPower;
  return id ? { fruit: POWERS[id].type, power: id } : item;
});

// ---------- Texte ----------
const powerMoveText = owner => { const { name, text } = SPECIALS[powerMove(owner)]; return `${name}: ${text}`; };
const worldText = ({ power, awake }) => POWERS[power].world?.[awake ? 1 : 0] || '';
const powerText = owner => [powerMoveText(owner), worldText(owner)].filter(Boolean).join(' ');
const powerLines = owner => owner.power ? [element('p', 'powerText', powerMoveText(owner)), ...(worldText(owner) ? [element('p', 'powerText', worldText(owner))] : [])] : [];
tune('demoteText', (text, { power }) => power ? `${text} The ${POWERS[power].name} Fruit will turn up in a shop again.` : text);

// ---------- Gegnerische Captains ----------
tune('threatBox', (boxes, place) => {
  const [captain] = piratesAt(place).crew;
  if (!captain.power) return boxes;
  const box = element('div', boxes.length ? 'omen' : 'threat omen'), all = boxes[0] || box;
  box.append(element('b', '', `${POWERS[captain.power].name} Fruit:`), ` ${captain.name} has it. In a fight round by round: ${OMENS[POWERS[captain.power].omen]}`);
  if (boxes.length) all.append(box);
  return [all];
});
on('win', ({ enemy, view }) => {
  const [captain] = enemy.crew;
  if (captain.power) view.append(element('p', '', `${captain.name} carries the ${POWERS[captain.power].name} Fruit. Without ${captain.name} in your crew${game.home ? ' or your town' : ''}, it turns up in a shop sooner or later.`));
});

// ---------- Anzeige im Kampf und bei der Auswahl ----------
tune('fight', (options, place, picks) => ({ ...options, autos: picks.filter(id => SPECIALS[id].auto), omen: POWERS[piratesAt(place).crew[0].power]?.omen }));
tune('fightNotes', (texts, fight) => [...texts, ...effectTexts(fight), ...(fight.omen && fight.charging ? [OMENS[fight.omen]] : [])]);
on('pickRow', (row, id, who) => {
  const { power, auto } = SPECIALS[id];
  if (!power) return;
  const [head] = row.children;
  head.prepend(fruitIcon(POWERS[power].type, 16, power), ' ');
  if (auto) head.append(element('span', 'autoTag', 'Automatic'));
  row.append(element('span', 'carrier', `${POWERS[power].name} Fruit of ${who.name}`));
});

// ---------- Erwachen ----------
on('commanded', ({ place, won, picks, used, view }) => {
  if (!won) return;
  const strong = defenseAtk(place) >= attackAtk(place) * MASTERY_STRENGTH;
  for (const member of fighters()) {
    if (!member.power || member.awake) continue;
    const { name } = POWERS[member.power], move = powerMove(member), goal = masteryGoal(member);
    if (!picks.includes(move) || !SPECIALS[move].auto && !used.includes(move)) continue;
    if (!strong) { view.append(element('p', 'label', `${name} Fruit: they were too weak to help its awakening.`)); continue; }
    member.mastery = (member.mastery || 0) + 1;
    unsaved = true;
    if (member.mastery < goal) { view.append(element('p', '', `${name} Fruit: awakening ${member.mastery} of ${goal}`)); continue; }
    delete member.mastery;
    member.awake = 'new';
    for (const list of Object.values(game.picks)) if (list.includes(move)) list[list.indexOf(move)] = powerMove(member);
    view.append(element('p', 'win masterful', `Something stirs in the ${name} Fruit...`));
  }
});
on('idle', () => {
  const member = quietNow() && ownPeople(game).find(m => m.awake === 'new');
  if (!member) return;
  member.awake = true;
  unsaved = true;
  releaseKeys();
  playSound('awaken');
  if (!$('crewPanel').hidden) showCrew(game);
  const view = fruitView(member);
  view.classList.add('awakening');
  ask({ title: `The ${POWERS[member.power].name} Fruit awakens!`, text: `${member.name} has mastered it. From now on, its power is much greater.`, content: view, buttons: [{ label: 'Continue' }] });
});

// ---------- Crew-Fenster: alle eigenen Früchte mit Zug, Wirkung und Fortschritt ----------
const powerBox = element('details', 'powers');
$('rooms').after(powerBox);
on('crewWindow', () => {
  const carriers = ownPeople(game).filter(m => m.power), whereOf = m => game.crew.members.includes(m) ? '' : divisionPeople(game).includes(m) ? ' (Division)' : ' (in your town)';
  powerBox.hidden = !carriers.length;
  powerBox.replaceChildren(element('summary', '', `Unique Devil Fruits (${carriers.length})`), ...carriers.map(member => {
    const row = element('div', 'power'), text = element('div'), bar = element('div', 'trainingBar'), fill = element('div'), done = Math.min(member.mastery || 0, masteryGoal(member) - 1);      // früher brauchte es mehr Siege
    text.append(element('b', '', fruitName(member)), ` of ${member.name}${whereOf(member)}`, ...powerLines(member));
    fill.style.width = done / masteryGoal(member) * 100 + '%';
    bar.append(fill);
    text.append(...(member.awake ? [element('p', 'win', 'Awakened')] : [element('p', 'label', `Awakening ${done} of ${masteryGoal(member)}`), bar]));
    row.append(fruitIcon(member.fruit, 30, member.power), text);
    return row;
  }), ...(carriers.some(m => !m.awake) ? [element('p', 'label', `To awaken a fruit, win fights round by round in which you use its move, against at least ${MASTERY_STRENGTH * 100}% of your ATK.`)] : []),
  ...(carriers.some(m => divisionPeople(game).includes(m)) ? [element('p', 'label', 'In a Division, only the Snail Fruit works outside of fights.')] : []),
  ...(carriers.some(m => whereOf(m) === ' (in your town)') ? [element('p', 'label', 'In your town, a fruit rests.')] : []));
});

// ---------- Wirkungen außerhalb des Kampfs ----------
// 0: niemand an Bord hat sie, 1: ja, 2: erwacht
const powerAboard = id => { const member = game?.crew.members.find(m => m.power === id); return member ? member.awake ? 2 : 1 : 0; };
const withPower = (id, change) => (value, ...data) => { const level = powerAboard(id); return level ? change(value, level, ...data) : value; };
tune('stepMs', withPower('albatross', (ms, level) => ms / (1 + .2 * level)));
tune('joinChance', withPower('applause', (chance, level) => chance * (1 + .25 * level)));
tune('hireCost', withPower('ledger', (price, level) => price * (1 - .1 * level)));
tune('hireNotes', withPower('ledger', (notes, level) => [...notes, element('p', 'label', `Your Ledger Fruit makes hiring ${10 * level}% cheaper.`)]));
tune('rewardShare', withPower('rumor', share => share * 1.5));
tune('rewardNote', withPower('rumor', note => `${note} (50% more thanks to your Rumor Fruit)`));
tune('retreatCost', withPower('fog', share => share / 2));
tune('escapeCost', withPower('fog', () => 0));
tune('escapeLabel', withPower('fog', () => 'Escape into the fog for free'));
tune('rematchNow', withPower('fog', (now, level) => now || level === 2));
on('tick', passed => {
  if (powerAboard('rumor') === 2 && game.wanted && !hasPoneglyph('hideout')) game.hunt += passed / 2;
  game.respawn.people -= passed * .25 * powerAboard('pollen');
});
on('win', ({ place, enemy, view }) => {
  const level = powerAboard('magpie'), more = place.crew ? Math.round(enemy.berry * .2 * level) : 0;
  if (!more) return;
  game.berry += more;
  view.append(element('p', 'berry', `Your Magpie Fruit finds ${formatBerry(more)} more.`));
  updateHud();
});
// Snail wirkt nur in einer Division, die gerade Wache hält
const snailShare = () => { const guard = game?.divisions.filter(isOnGuard).flatMap(d => d.members).find(m => m.power === 'snail'); return guard ? guard.awake ? .3 : .15 : 0; };
tune('safeAtk', atk => Math.round(atk * (1 - snailShare()) / 10) * 10);
tune('guardNotes', notes => snailShare() ? [...notes, element('p', 'label', `The Snail Fruit makes your islands ${snailShare() * 100}% easier to guard.`)] : notes);

// ---------- Bild und Klang im Kampf ----------
// Jeder Zug nutzt das Bild und den Klang, die zu ihm passen (js/effects.js, js/sound.js), dazu steigt das Zeichen seiner Frucht über dem Schiff auf.
// Bei Zoan stürmt es selbst auf den Gegner zu, denn nicht jedes Tier sieht aus wie das Raubtier aus js/effects.js.
const POWER_ELEMENTS = { fog: 'smoke', pollen: 'sand', salt: 'frost', ink: 'tide', quicksilver: 'tide', ash: 'ember', aurora: 'storm' };
tune('logiaElement', (element, power) => POWER_ELEMENTS[power] || element);      // auch auf Porträts und beim Gegner
for (const id in POWERS) for (const move of [id, id + 'Awake']) {
  const { auto, heal, deal } = SPECIALS[move], { type, color, sign } = POWERS[id];
  if (auto) continue;
  const look = heal ? 'doctor' : type !== 'logia' && deal <= .5 ? 'cover' : type;
  if (!heal) SOUNDS[move] = SOUNDS[look];
  MOVE_EFFECTS[move] = (g, at, age, fx) => {
    const charge = look === 'zoan', u = phase(age, .1, .5), size = charge ? 5 + u * 3 : 3;
    if (!charge) MOVE_EFFECTS[look](g, at, age, { ...fx, element: POWER_ELEMENTS[id] });
    const x = at.ours.x + (charge ? (at.foe.x - at.ours.x) * u ** 1.4 : 0) - size * 3, y = at.line - (charge ? 40 + size * 3 : 78 + easeOut(age) * 14);
    g.globalAlpha = charge ? 1 - phase(age, .6, .8) : Math.min(1, Math.sin(age * Math.PI) * 1.6);
    for (const [paint, grow] of [['#0a1626', 2], [color, 1], ['#ffffff', 0]])
      sign.forEach((row, r) => [...row].forEach((c, n) => { if (c === '#') dot(g, paint, x + n * size, y + r * size, Math.ceil(size) + grow * 2); }));
    g.globalAlpha = 1;
    if (charge) impactStar(g, at.foe.x, at.line - 32, phase(age, .48, .9), 48, [color, '#ffe07a', '#ffffff']);
  };
}
