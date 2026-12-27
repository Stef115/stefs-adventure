// ---------- Leben auf den Inseln: Leute, Shop und Werft ----------
const SERVICE_NAMES = { people: 'People for hire', shop: 'Shop', shipyard: 'Shipyard', poneglyph: 'Poneglyph', wildlife: 'Wildlife', redPoneglyph: 'Red Poneglyph', territory: 'Your territory' };

// Größere Inseln haben mehr zu bieten, die drei festen Inseln der Grand Line haben immer alles
function randomServices(island) {
  const size = islandShape(island).length;
  if (island.kind || size >= 4) return ['people', 'shop', 'shipyard'];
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
const fullAtk = ({ atk, haki = [], fruit, weapon }) => atk * 2 ** haki.length + (fruit ? FRUITS[fruit].atk : 0) + (weapon ? weapon.atk : 0);
// ATK als Lower tier member, die Waffe muss vorher abgegeben werden
const lowerTierAtk = person => deckhandAtk(fullAtk({ ...person, weapon: null }));
const LOWER_TIER_TEXT = 'Lower tier members are simple helpers. They need no place on your ship, but add only 1 to 3 ATK each and never get stronger.';
// Erklärt überall, wo jemand mitkommen will, den Unterschied zwischen einem richtigen Mitglied und einem Lower tier member
function tierGuide() {
  const guide = element('div', 'tierGuide'), { members } = game.crew, places = currentShip().crew, full = crewIsFull();
  const card = (className, title, text, place) => {
    const box = element('div', className);
    box.append(element('b', '', title), element('p', '', text), element('p', 'tierPlace', place));
    return box;
  };
  guide.append(
    card(full ? 'tierMember full' : 'tierMember', 'Crew member', 'A real fighter. Brings all their ATK, role and powers, and gets stronger with every win.', full ? `No place left: ${members.length} of ${places} taken` : `Needs a place: ${members.length} of ${places} taken`),
    card('tierLower', 'Lower tier', 'A simple helper. Adds only 1 to 3 ATK, has no role or powers and stays that way for good.', 'Needs no place, take as many as you like'));
  return tuned('tierGuide', guide);
}
function randomRole() {
  return Object.keys(ROLES)[Math.floor(Math.random() / ROLE_CHANCE)] || null;
}
function randomFighter(area, range) {
  const atk = randInt(...range);
  return { name: randomName(), atk, role: randomRole(), haki: randomHaki(area, atk), fruit: Math.random() < FRUIT_CHANCE[area] ? randomFruit() : null };
}

// Familienname zuerst, wie in Japan
function randomName() {
  return pick(FAMILY_NAMES) + (Math.random() < CHANCE_OF_D ? ' D. ' : ' ') + pick(GIVEN_NAMES);
}

function randomPerson(island) {
  const [fighter] = armSome([randomFighter(islandArea(island), islandAtkRange(island))]);
  return tuned('newPerson', { ...fighter, price: hirePrice(fullAtk(fighter)) }, island);
}

// island.poneglyph ist eine Fähigkeit aus PONEGLYPHS, island.poneglyphRead = schon entziffert. Erst nach hideRedPoneglyphs aufrufen.
function hidePoneglyphs(islands) {
  for (const island of islands) { delete island.poneglyph; delete island.poneglyphRead; }
  const place = (name, isAllowed) => {
    const free = islands.filter(i => i.route !== undefined && !i.red && !i.poneglyph && isAllowed(i));
    if (free.length) pick(free).poneglyph = name;
  };
  const names = Object.keys(PONEGLYPHS), routes = ROUTE_NAMES.map((_, route) => route);
  // Routen in zufälliger Reihenfolge; gibt es mehr Routen als Fähigkeiten, kommen welche doppelt vor (und umgekehrt)
  for (let n = 0, left = []; n < Math.max(names.length, routes.length); n++) {
    if (!left.length) left = [...routes];
    const [route] = left.splice(randInt(0, left.length - 1), 1);
    place(n < names.length ? names[n] : pick(names), i => i.sea === 0 && i.route === route);
  }
  for (const name of names) place(name, i => i.sea === 1);
}
// Wirkt eine Fähigkeit gerade? Nicht, solange die Insel angegriffen wird.
const hasPoneglyph = name => tuned('hasPoneglyph', myTerritories().some(i => i.poneglyph === name && i.poneglyphRead && !i.enemy), name);
function decipherPoneglyph(island) {
  if (island.poneglyphRead || !hasRole('archaeologist')) return;
  releaseKeys();
  playSound('magic');
  island.poneglyphRead = true;
  afterDeal();
  const { name, ability } = PONEGLYPHS[island.poneglyph], reader = game.crew.members.find(member => member.role === 'archaeologist');
  ask({
    title: name,
    text: `${reader.name} reads the ancient writing. ${ability} ${island.own ? 'It works as long as this island is yours.' : 'It only works while this island is yours, so raise your flag here!'}`,
    buttons: [{ label: 'Continue' }],
  });
}

// Die vier roten Poneglyphs liegen auf vier normalen Inseln der New World. island.red ist 'unread' oder 'read'.
function hideRedPoneglyphs(islands) {
  const free = islands.filter(i => i.sea === 1 && i.route !== undefined);
  for (let n = 0; n < RED_PONEGLYPHS; n++) free.splice(randInt(0, free.length - 1), 1)[0].red = 'unread';
}
const redsRead = () => game.islands.filter(i => i.red === 'read').length;

// Ganz selten liegt im Shop eine Teufelsfrucht; welche es ist, stellt sich erst beim Essen heraus
function stockShop(island) {
  if (island.services.includes('shop') && Math.random() < SHOP_FRUIT_CHANCE)
    island.fruitPrice = Math.round(randInt(...SHOP_FRUIT_PRICE) / 1000) * 1000;
}

const peopleRange = island => PEOPLE_BY_SIZE[island.kind ? 4 : islandShape(island).length];
const maxPeople = island => peopleRange(island)[1];

// Würfelt aus, was es auf der Insel gibt, sobald man sie zum ersten Mal ansieht
function settleIsland(island) {
  if (island.services) return;
  island.services = randomServices(island);
  const count = randInt(...peopleRange(island));
  island.people = island.services.includes('people') ? Array.from({ length: count }, () => randomPerson(island)) : [];
  stockShop(island);
  stockWeapon(island);
  unsaved = true;
}

// Gibt es auf einer besuchten Insel nichts mehr zu tun? Normale Poneglyphs zählen nicht, für sie muss einem die Insel gehören,
// und Wildlife auch nicht, weil es sich immer wieder bekämpfen lässt.
// Wird immer neu berechnet, weil z. B. der letzte Schiffsausbau viele Inseln auf einmal erledigt.
// Wer seit dem letzten Besuch neu angekommen ist (newPeople), zählt erst beim nächsten Besuch: bis dahin bleibt die Flagge
// grün und bekommt ein Ausrufezeichen.
function isFinished(island) {
  const { services, people, fruitPrice, red, newPeople = 0, shopWeapon } = island;
  if (!services || red === 'unread') return false;
  return people.length <= newPeople && !fruitPrice && !shopWeapon && !(services.includes('shipyard') && nextShip(island));
}

// ---------- Crew, Kampf und Werft ----------
const currentShip = () => SHIPS[game.shipLevel];
// Schiff, das diese Werft als Nächstes anbietet (undefined = keins)
function nextShip(island) {
  const next = SHIPS[game.shipLevel + 1];
  return next?.notInOceans && islandArea(island) === 'ocean' ? undefined : next;
}
const sumAtk = members => members.reduce((sum, member) => sum + fullAtk(member), 0);
const hasRole = role => tuned('hasRole', game.crew.members.some(member => member.role === role), role);
// Wer gerade mitkämpft: alle, außer ein Raum auf dem Schiff beschäftigt sie (js/rooms.js). Rollen wirken trotzdem weiter.
const fighters = () => tuned('fighters', game.crew.members);
// Der Cook stärkt alle anderen, aber nicht sich selbst
function cookBonus(members = fighters()) {
  const cooks = game.crew.members.filter(member => member.role === 'cook');
  if (!cooks.length) return 0;
  const own = cooks.every(cook => members.includes(cook)) ? Math.min(...cooks.map(fullAtk)) : 0;
  return Math.floor((sumAtk(members) + game.crew.deckhands.atk - own) * COOK_BONUS);
}
const crewAtk = (members = fighters()) => sumAtk(members) + game.crew.deckhands.atk + cookBonus(members);
// Mit allen an Bord: zählt für Revanchen und fürs Lernen, damit es nichts bringt, dafür jemanden aus dem Kampf zu nehmen
const fullCrewAtk = () => crewAtk(game.crew.members);
// Steht überall, wo man gegen jemanden verloren hat
const rematchText = foe => tuned('rematchText', `Come back when your crew has more than ${foe.lostAtk.toLocaleString('en-US')} ATK.`, foe);
const shipPrice = ship => Math.round(tuned('shipPrice', ship.price) * (hasRole('shipwright') ? 1 - SHIPWRIGHT_DISCOUNT : 1));
const crewIsFull = () => game.crew.members.length >= currentShip().crew;

// Nach einem Sieg: die eigene ATK der Besiegten (ohne Haki und Frucht) kommt gleichmäßig verteilt zur Crew dazu,
// der Rest ab dem Captain. Von Schwächeren lernt man weniger: siehe LEARN_EXPONENT.
// members und strength: wer lernt und wie stark alle zusammen sind, falls es nicht die eigene Crew ist.
// Vor addMember aufrufen: wer erst danach mitkommt, behält einfach seine eigenen Werte.
function gainAtk(beaten, share = 1, members = fighters(), strength = fullCrewAtk()) {
  const own = beaten.reduce((sum, member) => sum + member.atk, 0);
  const gain = Math.max(1, Math.round(own * Math.min(1, sumAtk(beaten) / strength) ** LEARN_EXPONENT * share));
  members.forEach((member, n) => member.atk += Math.floor(gain / members.length) + (n < gain % members.length ? 1 : 0));
  return gain;
}

// Training: points sind Bruchteile einer ATK und sammeln sich in game.training. Jede volle ATK geht an das
// Mitglied mit der wenigsten eigenen ATK, denn die Schwächsten lernen am meisten von den anderen.
function train(points) {
  const total = (game.training || 0) + points, whole = Math.floor(total);
  game.training = total - whole;
  for (let i = 0; i < whole; i++)
    fighters().reduce((weakest, member) => member.atk < weakest.atk ? member : weakest).atk++;
  unsaved = true;
  return whole;
}

// ---------- Rote Poneglyphs und der große Schatz ----------
function readPoneglyph(island) {
  if (island.red !== 'unread' || !hasRole('archaeologist')) return;
  releaseKeys();
  playSound('magic');
  island.red = 'read';
  afterDeal();
  const read = redsRead(), reader = game.crew.members.find(member => member.role === 'archaeologist');
  ask({
    title: `Red Poneglyph ${read} of ${RED_PONEGLYPHS}`,
    text: `${reader.name} reads the ancient writing. ` + (read < RED_PONEGLYPHS
      ? `${RED_PONEGLYPHS - read} more ${RED_PONEGLYPHS - read === 1 ? 'is' : 'are'} hidden in the New World.`
      : `Together, the four stones point to ${NAMES.final}. Your Log Pose will lead you there!`),
    buttons: [{ label: 'Continue' }],
  });
}
const treasureIsReady = () => !game.treasure && redsRead() === RED_PONEGLYPHS;
// Ende des Abenteuers, danach darf man weiterspielen
function findTreasure() {
  const here = placeUnderShip();
  if (!treasureIsReady() || !here || here.kind !== 'final' || here.enemy) return;
  releaseKeys();
  playSound('win');
  game.treasure = true;
  game.berry += TREASURE_BERRY;
  afterDeal();
  ask({
    title: 'You found the great treasure!',
    text: `${game.crew.members[0].name} and ${game.crew.name} have read all four red Poneglyphs and reached the end of the world. `
      + `The treasure holds ${formatBerry(TREASURE_BERRY)}, and nobody will ever forget your names. You can keep sailing as long as you like.`,
    buttons: tuned('treasureButtons', [{ label: 'Keep sailing' }]),
  });
}
// Damit niemand ohne Archaeologist festsitzt, wartet auf der letzten Insel immer einer, solange man ihn braucht
function bringArchaeologist(island) {
  if (!island || island.kind !== 'final' || island.enemy || hasRole('archaeologist') || redsRead() === RED_PONEGLYPHS) return;
  settleIsland(island);
  if (island.people.some(person => person.role === 'archaeologist')) return;
  island.people.push({ ...randomPerson(island), role: 'archaeologist' });
  unsaved = true;
}

// ---------- Wildlife ----------
// Wird beim ersten Ansehen ausgewürfelt: { name, level, lostAtk? }
function wildlifeOf(island) {
  if (!island.wildlife) {
    const area = islandArea(island), { start, end } = WILDLIFE_LEVELS[area];
    const progress = island.kind ? 1 : island.route === undefined ? 0 : island.step / (ROUTE_LENGTH - 1);
    const [min, max] = [0, 1].map(n => Math.round(start[n] + (end[n] - start[n]) * progress));
    island.wildlife = { name: pick(WILDLIFE_NAMES[area]), level: randInt(min, max) };
    unsaved = true;
  }
  return island.wildlife;
}
function wildlifeAtk(island) {
  const area = islandArea(island), { start, end } = WILDLIFE_LEVELS[area], [min, max] = WILDLIFE_ATK[area];
  return Math.round(min * (max / min) ** ((wildlifeOf(island).level - start[0]) / (end[1] - start[0])));
}
// So viel ATK bringt ein Sieg. Viel stärkeres Wildlife zählt höchstens doppelt so stark wie die eigene Crew.
function wildlifeGain(atk) {
  const ours = fullCrewAtk();
  return WILDLIFE_GAIN * Math.min(atk, ours * 2) * Math.min(1, atk / ours) ** LEARN_EXPONENT;
}
let wildlifeResult = null;     // Ergebnis des letzten Kampfes: { island, text, won }
function fightWildlife(island) {
  const wildlife = wildlifeOf(island), atk = wildlifeAtk(island);
  if (!canRematch(wildlife)) return;
  if (Math.random() < winChance(atk)) {
    playSound('winSmall');
    const gained = train(wildlifeGain(atk));
    const stronger = wildlife.level < WILDLIFE_LEVELS[islandArea(island)].most;
    if (stronger) wildlife.level++;
    wildlifeResult = { island, won: true, text: `You won! Your crew ${gained ? `gains ${gained} ATK` : 'learned a little'}.${stronger ? ` Stronger animals arrive: level ${wildlife.level}.` : ''}` };
  } else {
    playSound('loseSmall');
    wildlife.lostAtk = fullCrewAtk();
    wildlifeResult = { island, won: false, text: 'You lost!' };
  }
  afterDeal();
}

function addMember({ name, atk, role, haki, fruit, weapon, power }) {
  game.crew.members.push({ name, atk, role, haki, fruit, ...(weapon && { weapon }), ...(power && { power }) });
}
function addDeckhand(person) {
  const { deckhands } = game.crew;
  deckhands.count++;
  deckhands.atk += lowerTierAtk(person);
  dropWeapon(person);            // die Waffe kommt ins Inventar
}
function joinCrew(island, person) {
  island.people = island.people.filter(p => p !== person);
  addMember(person);
}

function demoteLoss(member) {
  const { role, haki, fruit, weapon } = member, back = tuned('demoteText', weapon ? ` You get ${weapon.name} back.` : '', member);
  const lost = [haki?.length && 'Haki', fruit && 'Devil Fruit', role && `role as ${ROLES[role].name}`].filter(Boolean);
  if (!lost.length) return back;
  const last = lost.pop();
  return ` Their ${lost.length ? `${lost.join(', ')} and ` : ''}${last} will be lost.` + back;
}
// Nur Mitglieder, nie den Captain. Haki, Teufelsfrucht, Rolle und die alte ATK sind danach weg.
function askToDemote(member) {
  if (tuned('askToDemote', false, member)) return;
  releaseKeys();
  const now = fullAtk(member), then = lowerTierAtk(member);
  ask({
    title: `Demote ${member.name}?`,
    text: `They become a lower tier member: ${then} ATK instead of ${now.toLocaleString('en-US')}. ${LOWER_TIER_TEXT} They cannot be promoted again.` + demoteLoss(member),
    buttons: [{ label: 'Yes, demote', action: () => demote(member) }, { label: 'No, keep them' }],
  });
}
function demote(member) {
  const { crew } = game;
  crew.members = crew.members.filter(m => m !== member);
  const kept = weaponKept(member);
  addDeckhand(member);
  showToast(`${member.name} is now a lower tier member.${kept}`);
  afterDeal();
}

const hireCost = person => Math.round(tuned('hireCost', person.price) / 1000) * 1000;
// choice aus recruitChoices: wer keinen Platz an Bord braucht, geht direkt in eine Division oder wartet daheim
function hire(island, person, choice) {
  if ((!choice && crewIsFull()) || game.berry < hireCost(person)) return;
  playSound('coin');
  game.berry -= hireCost(person);
  if (choice) {
    island.people = island.people.filter(p => p !== person);
    choice.add(person);
  } else joinCrew(island, person);
  showToast(`${person.name} ${choice ? choice.done : 'joined your crew'}!`);
  afterDeal();
}

function fight(island, person) {
  if (!canRematch(person)) return;
  if (Math.random() < winChance(fullAtk(person))) {
    playSound('winSmall');
    const gain = gainAtk([person]);
    const reward = rewardFor(person), manager = crewManager(() => redrawDialog(show));
    const take = (label, how, add) => ({ label, action: () => {
      const kept = add === addDeckhand ? weaponKept(person) : '';
      island.people = island.people.filter(p => p !== person);
      add(person);
      showToast(`${person.name} ${how}!${kept}`);
      afterDeal();
    } });
    function show() {
      const view = element('div');
      view.append(posterView(person), tierGuide(), manager());
      ask({
        title: `You beat ${person.name}!`,
        text: `Your crew gains ${gain} ATK. Take them with you or hand them over to the marines for their bounty${rewardNote()}?`,
        content: view,
        buttons: [
          ...(crewIsFull() ? [] : [take(`Crew member: +${fullAtk(person).toLocaleString('en-US')} ATK`, 'joined your crew', addMember)]),
          ...recruitChoices(person).map(({ label, done, add }) => take(label, done, add)),
          take(`Lower tier: +${lowerTierAtk(person)} ATK`, 'joined your crew as a lower tier member', addDeckhand),
          { label: `Hand over: ${formatBerry(reward)}`, action: () => {
            island.people = island.people.filter(p => p !== person);
            payReward([person]);
            showToast(`The marines paid you ${formatBerry(reward)} for ${person.name}.`);
          } },
        ],
        mustChoose: true,
      });
    }
    show();
  } else {
    playSound('loseSmall');
    person.lostAtk = fullCrewAtk();    // Anheuern geht weiterhin. Das alte Feld wonFight aus 0.03 zählt nicht mehr.
    showToast(`You lost the fight. Come back to ${person.name} when your crew is stronger.`);
  }
  afterDeal();
}

function upgradeShip(island) {
  const next = nextShip(island);
  if (!next || game.berry < shipPrice(next)) return;
  // Das größere Schiff braucht Platz: notfalls ein Tile nach links oder oben rücken
  const { x, y } = game.ship, water = tileAt(game.ship);
  const spots = [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]];
  const spot = spots.find(([a, b]) => shipTiles(a, b, next).every(([c, d]) => inMap(c, d) && world[key(c, d)] === water));
  if (!spot) return;
  playSound('coin');
  game.berry -= shipPrice(next);
  game.shipLevel++;
  [game.ship.x, game.ship.y] = [anim.fromX, anim.fromY] = spot;
  showToast(`Your ship is now a ${next.name}!`);
  afterDeal();
}

function afterDeal() {
  unsaved = true;
  checkOceans = true;
  drawMiniBase();                // Inseln können dadurch fertig geworden sein
  updateHud();
  if (shownPlace) showPlace(shownPlace);
  if (!$('crewPanel').hidden) showCrew(game);
  emit('deal');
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
  head.append(posterButton(person), personName(person), personAtk(person));
  tagsBelow(head);
  const buttons = element('div', 'deal');
  const chance = Math.round(winChance(fullAtk(person)) * 100);
  buttons.append(
    button(`Hire: ${formatBerry(hireCost(person))}`, !crewIsFull() && game.berry >= hireCost(person), () => hire(island, person)),
    ...(crewIsFull() ? recruitChoices(person) : []).map(choice => button(choice.division ? `Hire for ${divisionName(choice.division)}` : `Hire to wait in ${game.home.name}`, game.berry >= hireCost(person), () => hire(island, person, choice))),
    button(canRematch(person) ? `Fight: ${chance}%` : 'Fight lost', canRematch(person), () => fight(island, person)),
  );
  row.append(head, buttons);
  if (!canRematch(person)) row.append(element('p', 'warning', `They beat you. ${rematchText(person)}`));
  return row;
}

const SERVICE_CONTENT = {
  territory: island => territoryContent(island),       // steht in einer später geladenen Datei
  people(island) {
    if (!island.people.length) return [element('p', '', 'Nobody is left to hire here.')];
    const rows = island.people.map(person => personRow(island, person));
    if (crewIsFull()) rows.unshift(element('p', 'warning', 'Your ship is full. Make room in the crew window (Tab), or right after you beat somebody.'));
    return [...tuned('hireNotes', []), ...rows];
  },
  shop(island) {
    const fruit = element('span', 'personName', UNKNOWN_FRUIT);
    fruit.prepend(fruitIcon(), ' ');
    return [
      ...(island.fruitPrice ? shopOffer(fruit, '', 'Nobody knows what it does.', island.fruitPrice, !bagIsFull(), () => buyFruit(island)) : []),
      ...(island.shopWeapon ? weaponOffer(island) : []),
      ...potionOffer(),
    ];
  },
  wildlife(island) {
    const wildlife = wildlifeOf(island), atk = wildlifeAtk(island);
    const head = element('div', 'personHead'), deal = element('div', 'deal');
    head.append(icon('wildlife'), element('span', 'personName', `${wildlife.name} (level ${wildlife.level})`), element('div', 'atk', `${atk.toLocaleString('en-US')} ATK`));
    const ready = canRematch(wildlife);
    deal.append(button(ready ? `Fight: ${Math.round(winChance(atk) * 100)}%` : 'Fight lost', ready, () => fightWildlife(island)));
    const parts = [head, deal, trainingBar()];
    if (wildlifeResult?.island === island) parts.push(element('p', wildlifeResult.won ? '' : 'warning', wildlifeResult.text));
    parts.push(ready
      ? element('p', 'label', 'Fight them as often as you like to train your crew. Once you are much stronger, you learn less.')
      : element('p', 'warning', rematchText(wildlife)));
    return parts;
  },
  poneglyph(island) {
    const stone = element('p', '', 'A huge stone block covered in ancient writing.');
    if (!island.poneglyphRead) {
      const deal = element('div', 'deal'), expert = hasRole('archaeologist');
      deal.append(button('Read', expert, () => decipherPoneglyph(island)));
      return [stone, deal, ...(expert ? [] : [element('p', 'warning', 'Only an Archaeologist in your crew can read it.')])];
    }
    const { name, ability } = PONEGLYPHS[island.poneglyph];
    return [stone, element('p', '', `${name}: ${ability}`), island.own
      ? element('p', 'label', 'It works as long as this island is yours and not under attack.')
      : element('p', 'warning', 'It only works while this island is yours. Raise your flag here!')];
  },
  redPoneglyph(island) {
    const count = element('p', 'label', `Red Poneglyphs read: ${redsRead()} of ${RED_PONEGLYPHS}`);
    if (island.red === 'read') return [element('p', '', island.inherited ? 'Your ancestor has read this one.' : 'You have read this one.'), count];
    const deal = element('div', 'deal'), expert = hasRole('archaeologist');
    deal.append(button('Read', expert, () => readPoneglyph(island)));
    return [
      element('p', '', 'A blood-red stone block. It holds a part of the way to the great treasure.'),
      deal, ...(expert ? [] : [element('p', 'warning', 'Only an Archaeologist in your crew can read it.')]), count,
    ];
  },
  shipyard(island) {
    const ship = currentShip(), next = nextShip(island);
    const info = element('p', '', `Your ship: ${ship.name}, room for ${ship.crew}`);
    if (!next) return [info, element('p', '', SHIPS[game.shipLevel + 1] ? 'Shipyards in the oceans cannot build a bigger ship. Look for one on the Grand Line.' : 'There is no bigger ship.')];
    const deal = element('div', 'deal');
    deal.append(button(`Upgrade: ${formatBerry(shipPrice(next))}`, game.berry >= shipPrice(next), () => upgradeShip(island)));
    return [info, element('p', '', `Next: ${next.name}, room for ${next.crew}${hasRole('shipwright') ? ' (cheaper thanks to your Shipwright)' : ''}`), deal];
  },
};

// Je Angebot ein aufklappbarer Bereich, immer nur einer offen, damit das Fenster kurz bleibt
let openService = null, openServiceAt = null;
function serviceSection(island, service, docked) {
  const section = element('details');
  const count = service === 'people' ? ` (${island.people.length})` : '';
  const title = element('summary', '', SERVICE_NAMES[service] + count);
  title.prepend(icon(service));
  section.name = 'service';
  section.open = openService === service;
  // merken, weil das Fenster nach jedem Handel neu aufgebaut wird
  title.onclick = () => { openService = section.open ? null : service; };
  section.append(title, ...tuned('service', SERVICE_CONTENT[service](island), service, island));
  if (!docked) for (const b of section.querySelectorAll('button:not(.miniPoster)')) b.disabled = true;      // aus der Ferne nur ansehen
  return section;
}

function serviceTitle(service) {
  const title = element('h3', '', SERVICE_NAMES[service]);
  title.prepend(icon(service));
  return title;
}

function renderIslandInfo(island) {
  if (island.enemy) {
    $('placeInfo').replaceChildren(element('p', 'warning', island.own ? `The ${island.enemy.name} are attacking your island. ${earnsUnderAttack() ? 'It still earns Berry, but you cannot use it' : 'It earns nothing'} until somebody beats them.${guardAtk() ? ` ${game.divisions.length > 1 ? 'Your Divisions fight' : 'Your Division fights'} on your side with ${guardAtk().toLocaleString('en-US')} ATK.` : ''}` : `${isEmperor(island) ? 'Ruled by one of the four Emperors and' : isMarine(island) ? 'Marine base of' : 'Taken by'} the ${island.enemy.name}. Beat them to use this island.`), ...pirateInfo(island));
    return;
  }
  settleIsland(island);
  const docked = placeUnderShip() === island;
  const services = [...(island.own ? ['territory'] : []), ...island.services, 'wildlife', ...(island.poneglyph ? ['poneglyph'] : []), ...(island.red ? ['redPoneglyph'] : [])];
  if (openServiceAt !== island) {
    openServiceAt = island;
    openService = island.services.length === 1 ? island.services[0] : null;
  }
  const parts = services.map(service =>
    docked || island.visited ? serviceSection(island, service, docked) : serviceTitle(service));
  if (docked && canClaim(island)) parts.unshift(...claimOffer(island));
  if (!docked) island.visited ? parts.unshift(element('p', '', 'This island is open to you. Sail there to hire, fight or buy.'), ...(island.newPeople ? [element('p', 'fresh', 'Somebody new has arrived here!')] : [])) : parts.push(element('p', '', 'Sail here to visit.'));
  $('placeInfo').replaceChildren(...parts);
}
