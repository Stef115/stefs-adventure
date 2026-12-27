// ---------- Leben auf den Inseln: Leute, Shop und Werft ----------
const SERVICE_NAMES = { people: 'People for hire', shop: 'Shop', shipyard: 'Shipyard', poneglyph: 'Poneglyph' };

// Größere Inseln haben mehr zu bieten, die drei festen Inseln der Grand Line haben immer alles
function randomServices(island) {
  const size = islandShape(island).length;
  if (island.kind || size === 4) return ['people', 'shop', 'shipyard'];
  if (size > 1) return ['people', Math.random() < .6 ? 'shipyard' : 'shop'];
  return [Math.random() < .75 ? 'people' : 'shipyard'];
}

// ATK-Bereich [von, bis] in einem Gebiet; progress läuft von 0 (Anfang) bis 1 (Ende)
function atkRange(area, progress) {
  const { start, end } = ATK_RANGES[area];
  return [0, 1].map(n => Math.round(start[n] + (end[n] - start[n]) * progress));
}
function islandAtkRange(island) {
  if (island.route !== undefined) return atkRange(island.sea === 0 ? 'grand' : 'newWorld', island.step / (ROUTE_LENGTH - 1));
  if (island.kind) return atkRange(island.kind === 'final' ? 'newWorld' : 'grand', 1);
  return atkRange('ocean', 0);
}

const islandArea = island =>
  island.kind ? (island.kind === 'final' ? 'newWorld' : 'grand')
    : island.route === undefined ? 'ocean' : island.sea === 0 ? 'grand' : 'newWorld';

// Liste der Haki-Arten einer Person, meistens leer
function randomHaki(area, atk) {
  const haki = ['armament', 'observation'].filter(() => Math.random() < HAKI_CHANCE[area]);
  if (haki.length === 2 && atk >= CONQUEROR_MIN_ATK && Math.random() < CONQUEROR_CHANCE) haki.push('conqueror');
  return haki;
}
function randomFruit() {
  const types = Object.keys(FRUITS);
  let roll = Math.random() * types.reduce((sum, type) => sum + FRUITS[type].weight, 0);
  return types.find(type => (roll -= FRUITS[type].weight) < 0) || types[0];
}
// atk ist die eigene ATK einer Person, im Kampf zählt sie mit Haki und Teufelsfrucht
const fullAtk = ({ atk, haki = [], fruit }) => atk * 2 ** haki.length + (fruit ? FRUITS[fruit].atk : 0);
function randomFighter(area, range) {
  const atk = randInt(...range);
  return { name: randomName(), atk, haki: randomHaki(area, atk), fruit: Math.random() < FRUIT_CHANCE[area] ? randomFruit() : null };
}

// Familienname zuerst, wie in Japan
function randomName() {
  return pick(FAMILY_NAMES) + (Math.random() < CHANCE_OF_D ? ' D. ' : ' ') + pick(GIVEN_NAMES);
}

function randomPerson(island) {
  const fighter = randomFighter(islandArea(island), islandAtkRange(island));
  return { ...fighter, price: hirePrice(fullAtk(fighter)) };
}

// Manche Inseln haben zusätzlich zu ihren Angeboten einen Poneglyph
function hidePoneglyphs(islands) {
  for (const island of islands) if (!island.kind && Math.random() < PONEGLYPH_CHANCE) island.poneglyph = true;
}

// Ganz selten liegt im Shop eine Teufelsfrucht; welche es ist, stellt sich erst beim Essen heraus
function stockShop(island) {
  if (island.services.includes('shop') && Math.random() < SHOP_FRUIT_CHANCE)
    island.fruitPrice = Math.round(randInt(...SHOP_FRUIT_PRICE) / 1000) * 1000;
}

// Würfelt aus, was es auf der Insel gibt, sobald man sie zum ersten Mal ansieht
function settleIsland(island) {
  if (island.services) return;
  island.services = randomServices(island);
  const count = randInt(...PEOPLE_BY_SIZE[island.kind ? 4 : islandShape(island).length]);
  island.people = island.services.includes('people') ? Array.from({ length: count }, () => randomPerson(island)) : [];
  stockShop(island);
  unsaved = true;
}

// ---------- Crew, Kampf und Werft ----------
const currentShip = () => SHIPS[game.shipLevel];
const sumAtk = members => members.reduce((sum, member) => sum + fullAtk(member), 0);
const crewAtk = () => sumAtk(game.crew.members) + game.crew.deckhands.atk;
const crewIsFull = () => game.crew.members.length >= currentShip().crew;

// Nach einem Sieg: die eigene ATK der Besiegten (ohne Haki und Frucht) kommt gleichmäßig verteilt zur Crew dazu,
// der Rest ab dem Captain. Von Schwächeren lernt man weniger: siehe LEARN_EXPONENT.
// Vor addMember aufrufen: wer erst danach mitkommt, behält einfach seine eigenen Werte.
function gainAtk(beaten) {
  const { members } = game.crew;
  const own = beaten.reduce((sum, member) => sum + member.atk, 0);
  const gain = Math.max(1, Math.round(own * Math.min(1, sumAtk(beaten) / crewAtk()) ** LEARN_EXPONENT));
  members.forEach((member, n) => member.atk += Math.floor(gain / members.length) + (n < gain % members.length ? 1 : 0));
  return gain;
}

function addMember({ name, atk, haki, fruit }) {
  game.crew.members.push({ name, atk, haki, fruit });
}
function addDeckhand(person) {
  const { deckhands } = game.crew;
  deckhands.count++;
  deckhands.atk += deckhandAtk(fullAtk(person));
}
function joinCrew(island, person) {
  island.people = island.people.filter(p => p !== person);
  if (crewIsFull()) addDeckhand(person);
  else addMember(person);
}

// Nur Mitglieder, nie den Captain. Haki, Teufelsfrucht und die alte ATK sind danach weg.
function askToDemote(member) {
  releaseKeys();
  const now = fullAtk(member), then = deckhandAtk(now);
  ask({
    title: `Demote ${member.name}?`,
    text: `They become a lower tier member: ${then} ATK instead of ${now}. Lower tier members need no room on your ship, but they cannot be promoted again.`
      + (member.haki?.length || member.fruit ? ' Their Haki and Devil Fruit will be lost.' : ''),
    buttons: [{ label: 'Yes, demote', action: () => demote(member) }, { label: 'No, keep them' }],
  });
}
function demote(member) {
  const { crew } = game;
  crew.members = crew.members.filter(m => m !== member);
  addDeckhand(member);
  showToast(`${member.name} is now a lower tier member.`);
  afterDeal();
}

function hire(island, person) {
  if (crewIsFull() || game.berry < person.price) return;
  playSound('coin');
  game.berry -= person.price;
  joinCrew(island, person);
  showToast(`${person.name} joined your crew!`);
  afterDeal();
}

function fight(island, person) {
  if (person.wonFight) return;
  if (Math.random() < winChance(fullAtk(person))) {
    playSound('winSmall');
    const gain = gainAtk([person]);
    const role = crewIsFull() ? ' as a lower tier member' : '';      // kein Platz mehr auf dem Schiff
    joinCrew(island, person);
    showToast(`You won! Your crew gains ${gain} ATK and ${person.name} joins you${role}!`);
  } else {
    playSound('loseSmall');
    person.wonFight = true;        // kein zweiter Versuch, Anheuern geht weiterhin
    showToast(`You lost the fight. ${person.name} will not fight you again.`);
  }
  afterDeal();
}

function upgradeShip() {
  const next = SHIPS[game.shipLevel + 1];
  if (!next || game.berry < next.price) return;
  // Das größere Schiff braucht Platz: notfalls ein Tile nach links oder oben rücken
  const { x, y } = game.ship, water = tileAt(game.ship);
  const spots = [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]];
  const spot = spots.find(([a, b]) => shipTiles(a, b, next).every(([c, d]) => inMap(c, d) && world[key(c, d)] === water));
  if (!spot) return;
  playSound('coin');
  game.berry -= next.price;
  game.shipLevel++;
  [game.ship.x, game.ship.y] = [anim.fromX, anim.fromY] = spot;
  showToast(`Your ship is now a ${next.name}!`);
  afterDeal();
}

function afterDeal() {
  unsaved = true;
  updateHud();
  if (shownPlace) showPlace(shownPlace);
  if (!$('crewPanel').hidden) showCrew(game);
}

// ---------- Inhalt des Inselfensters ----------
function element(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;      // als Text, nie als HTML
  return e;
}
function button(text, enabled, onclick) {
  const b = element('button', '', text);
  b.type = 'button';
  b.disabled = !enabled;
  b.onclick = onclick;
  return b;
}

function personRow(island, person) {
  const row = element('div', 'person');
  const head = element('div', 'personHead');
  head.innerHTML = STICKMAN;
  head.append(personName(person), personAtk(person));
  const buttons = element('div', 'deal');
  const chance = Math.round(winChance(fullAtk(person)) * 100);
  buttons.append(
    button(`Hire: ${formatBerry(person.price)}`, !crewIsFull() && game.berry >= person.price, () => hire(island, person)),
    button(person.wonFight ? 'Fight lost' : `Fight: ${chance}%`, !person.wonFight, () => fight(island, person)),
  );
  row.append(head, buttons);
  return row;
}

const SERVICE_CONTENT = {
  people(island) {
    if (!island.people.length) return [element('p', '', 'Nobody is left to hire here.')];
    const rows = island.people.map(person => personRow(island, person));
    if (crewIsFull()) rows.unshift(element('p', 'warning', 'Your crew is full. People you beat become lower tier members.'));
    return rows;
  },
  shop(island) {
    if (!island.fruitPrice) return [element('p', '', 'Nothing for sale right now.')];
    const head = element('div', 'personHead'), deal = element('div', 'deal');
    head.append(fruitIcon(), element('span', 'personName', UNKNOWN_FRUIT));
    deal.append(button(`Buy: ${formatBerry(island.fruitPrice)}`, game.berry >= island.fruitPrice, () => buyFruit(island)));
    return [head, element('p', '', 'Nobody knows what it does.'), deal];
  },
  poneglyph: () => [
    element('p', '', 'A huge stone block covered in ancient writing.'),
    element('p', '', 'The Poneglyph cannot be read yet.'),
  ],
  shipyard() {
    const ship = currentShip(), next = SHIPS[game.shipLevel + 1];
    const info = element('p', '', `Your ship: ${ship.name}, room for ${ship.crew}`);
    if (!next) return [info, element('p', '', 'There is no bigger ship.')];
    const deal = element('div', 'deal');
    deal.append(button(`Upgrade: ${formatBerry(next.price)}`, game.berry >= next.price, upgradeShip));
    return [info, element('p', '', `Next: ${next.name}, room for ${next.crew}`), deal];
  },
};

// Je Angebot ein aufklappbarer Bereich, immer nur einer offen, damit das Fenster kurz bleibt
let openService = null, openServiceAt = null;
function serviceSection(island, service, docked) {
  const section = element('details');
  const count = service === 'people' ? ` (${island.people.length})` : '';
  const title = element('summary', '', SERVICE_NAMES[service] + count);
  section.name = 'service';
  section.open = openService === service;
  // merken, weil das Fenster nach jedem Handel neu aufgebaut wird
  title.onclick = () => { openService = section.open ? null : service; };
  section.append(title, ...SERVICE_CONTENT[service](island));
  if (!docked) for (const b of section.querySelectorAll('button')) b.disabled = true;      // aus der Ferne nur ansehen
  return section;
}

function renderIslandInfo(island) {
  if (island.enemy) {
    $('placeInfo').replaceChildren(element('p', 'warning', `Taken by the ${island.enemy.name}. Beat them to use this island.`), ...pirateInfo(island));
    return;
  }
  settleIsland(island);
  const docked = placeUnderShip() === island;
  const services = island.poneglyph ? [...island.services, 'poneglyph'] : island.services;
  if (openServiceAt !== island) {
    openServiceAt = island;
    openService = services.length === 1 ? services[0] : null;
  }
  const parts = services.map(service =>
    docked || island.visited ? serviceSection(island, service, docked) : element('h3', '', SERVICE_NAMES[service]));
  if (!docked) island.visited ? parts.unshift(element('p', '', 'You have been here before. Sail back to hire, fight or buy.')) : parts.push(element('p', '', 'Sail here to visit.'));
  $('placeInfo').replaceChildren(...parts);
}
