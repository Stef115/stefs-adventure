// ---------- Home Port: eine eigene Insel wächst Stufe für Stufe zur Hafenstadt ----------
// game.home = { name, island, buildings: { tavern: 1 bis 3, ... }, carried, guests, guestIn, offers, offersIn } oder null. island ist der Name der Insel.
//   carried: das mitgebrachte Gebäude, es braucht weder Bauplatz noch Waren · guests: Leute wie auf Inseln · guestIn und offersIn: Rest in ms Spielzeit
//   offers = [{ item, price }], item wie im Inventar · statue: Stufe der Statue, fehlt vorher
// game.homePack = { type, level }: Gebäude, das beim Wechsel ins nächste Meer mitkam und auf die nächste Gründung wartet
// game.oldHomes = [{ name, island, sea, kind, land, buildings }], die neueste zuerst: Städte früherer Meere, nur noch zum Ansehen
// game.homeHint: Stadtname des Vorfahren, Vorschlag für die erste eigene Stadt
// Wird die Insel angegriffen, ruht alles (homeIsOpen), Gebäude gehen nie verloren.
const HOME_NAME = 24, TOWN_LEVELS = 3, OLD_HOMES_MAX = 4;
// Je Stufe. Die New World ist das große Sparziel am Ende: Stufe 1 und 2 schafft auch, wer nach zwei Stunden erst 400 Millionen hat, die ganze Stadt kostet über 7 Milliarden
const TOWN_PRICES = { ocean: [1e6, 6e6, 25e6], grand: [10e6, 40e6, 150e6], newWorld: [60e6, 300e6, 1500e6] };
const STATUE_PRICES = [5e8, 1e9, 25e8];      // Bronze, Silber, Gold: nur in der New World, sobald ein Gebäude fertig ist. Bringt nichts außer Ruhm
const TOWN_GOODS = { ocean: [0, 3, 8], grand: [0, 2, 5], newWorld: [0, 3, 10] };      // so viele Waren braucht eine Stufe, sie werden nicht verbraucht
const FLAG_GOODS = .5;               // Inseln, auf denen man nur die Flagge gehisst hat, liefern halb so viel wie eroberte
const TOWN_DANGER = .2;              // je Stufe so viel stärkere Angreifer, die Wache braucht entsprechend mehr ATK ...
const TOWN_FAME = .05;               // ... und so viel öfter trifft ein Angriff genau diese Insel
const GUEST_MS = [10 * 60e3, 7 * 60e3, 5 * 60e3], GUESTS_MAX = 3;
const GUEST_ATK = [1.5, 2.5, 4];     // auf die obere Hälfte der üblichen ATK dort. Weniger lohnt sich in der New World nie, dort ist die eigene Crew längst stärker
const GUEST_ROLE_CHANCE = .4;        // so oft hat ein Gast sicher eine besondere Rolle
const MARKET_MS = [8 * 60e3, 6 * 60e3, 5 * 60e3], MARKET_FRUIT_CHANCE = .4;
const MARKET_FRUIT_PRICE = { zoan: 20e6, paramecia: 20e6, logia: 60e6 }, MARKET_AREA = { ocean: 1, grand: 2, newWorld: 4 };
const MARKET_NAMED = 1.25, MARKET_WEAPON_PRICE = 1.3;
const YARD_DISCOUNT = [.15, .3, .5], FORGE_BONUS = [.1, .2, .3];

const TOWN = {
  tavern: { name: 'Tavern', good: 'rum', effect: n => `A strong guest for hire every ${GUEST_MS[n - 1] / 60e3} minutes${n > 1 ? `, ${Math.round((GUEST_ATK[n - 1] - 1) * 100)}% stronger` : ''}.` },
  market: { name: 'Black Market', good: 'spices', effect: n => `${n + 1} offers: Devil Fruits and rare weapons, new ones every ${MARKET_MS[n - 1] / 60e3} minutes.` },
  shipyard: { name: 'Shipyard', good: 'timber', effect: n => `Ship upgrades and rooms cost ${Math.round(YARD_DISCOUNT[n - 1] * 100)}% less, but only here.` },
  forge: { name: 'Forge', good: 'ore', effect: n => `All your weapons give ${Math.round(FORGE_BONUS[n - 1] * 100)}% more ATK.` },
};
const GOODS = { rum: 'Rum', spices: 'Spices', timber: 'Timber', ore: 'Ore' };
// Welche Landschaften liefern was? Je Gebiet anders (Schlüssel wie AREA_BIOMES), damit überall jede Ware auf etwa 40 % der Inseln vorkommt.
// Bubblegrove und Last Laugh Island liefern alles.
const GOOD_LANDS = {
  nw: { rum: ['forest', 'meadow'], spices: ['meadow', 'snow'], timber: ['forest', 'snow'], ore: ['snow'] },
  ne: { rum: ['tropical'], spices: ['meadow', 'jungle'], timber: ['forest', 'jungle'], ore: ['forest', 'meadow'] },
  sw: { rum: ['autumn'], spices: ['meadow', 'mushroom'], timber: ['forest', 'autumn'], ore: ['forest', 'mushroom'] },
  se: { rum: ['tropical'], spices: ['desert', 'jungle'], timber: ['jungle', 'savanna'], ore: ['desert', 'savanna'] },
  grand: { rum: ['tropical', 'autumn', 'cherry', 'snow'], spices: ['tropical', 'desert', 'jungle', 'mushroom'], timber: ['forest', 'autumn', 'cherry', 'jungle'], ore: ['desert', 'snow', 'forest', 'savanna'] },
  newWorld: { rum: ['cherry', 'snow', 'mushroom'], spices: ['crystal', 'mushroom', 'jungle'], timber: ['cherry', 'snow', 'jungle'], ore: ['volcano', 'crystal'] },
};
const LAND_NAMES = { cherry: 'Cherry Blossom', mangrove: 'Mangrove', gold: 'Golden' };
const landName = land => LAND_NAMES[land] || land[0].toUpperCase() + land.slice(1);

// ---------- Spielstand ----------
const isTownLevels = b => !!b && typeof b === 'object' && !Array.isArray(b) && Object.entries(b).every(([type, level]) => Object.hasOwn(TOWN, type) && Number.isInteger(level) && level > 0 && level <= TOWN_LEVELS);
const newOffersHome = () => ({ guests: [], guestIn: 60e3, offers: [], offersIn: 0 });
on('game', g => {
  g.home ??= null;
  g.homePack ??= null;
  g.oldHomes ??= [];
  // Die Insel gehört einem nicht mehr: dann ist die Stadt nur noch eine Erinnerung
  if (g.home && !g.islands.some(i => i.name === g.home.island && i.own)) leaveTown(g);
  forgeWeapons(g);
});
on('newGame', (g, { legacy }) => {
  const name = legacy && (legacy.saved.home?.name || legacy.saved.oldHomes?.[0]?.name || legacy.saved.homeHint);
  if (name) g.homeHint = String(name).slice(0, HOME_NAME);
});
saveChecks.push((g, { num, text, list, people, weapon }) => {
  const isName = t => text(t) && t.length > 0 && t.length <= HOME_NAME, { home, homePack, oldHomes, homeHint } = g;
  const isItem = i => !!i && (i.weapon ? weapon(i.weapon) : Object.hasOwn(FRUITS, i.fruit) && (i.power === undefined || i.power === null || (typeof POWERS === 'undefined' ? text(i.power) : Object.hasOwn(POWERS, i.power))));
  if (homeHint !== undefined && !isName(homeHint)) return false;
  if (homePack && !(Object.hasOwn(TOWN, homePack.type) && isTownLevels({ [homePack.type]: homePack.level }))) return false;
  if (!list(oldHomes) || oldHomes.length > OLD_HOMES_MAX || !oldHomes.every(t => !!t && isName(t.name) && text(t.island) && text(t.sea) && Object.hasOwn(GOOD_LANDS, t.kind) && Object.hasOwn(BIOMES, t.land) && isTownLevels(t.buildings))) return false;
  if (!allWeapons(g).every(w => w.unforged === undefined || num(w.unforged))) return false;
  if (!home) return home === null;
  const island = g.islands.find(i => i.name === home.island && i.own);
  return isName(home.name) && !!island && isTownLevels(home.buildings) && (home.carried === null || Object.hasOwn(home.buildings, home.carried))
    && (home.statue === undefined || Number.isInteger(home.statue) && home.statue > 0 && home.statue <= STATUE_PRICES.length)
    && Object.keys(home.buildings).length - (home.carried ? 1 : 0) <= townPlots(island) && num(home.guestIn) && num(home.offersIn)
    && people(home.guests) && home.guests.length <= GUESTS_MAX && home.guests.every(p => num(p.price))
    && list(home.offers) && home.offers.length <= TOWN_LEVELS + 2 && home.offers.every(o => !!o && num(o.price) && isItem(o.item));
});

// ---------- Regeln ----------
const isHome = island => !!game?.home && island.name === game.home.island;
const homeIsland = () => game.home ? game.islands.find(isHome) : undefined;
const homeIsOpen = () => { const island = homeIsland(); return !!island && !island.enemy; };
const townLevel = type => game.home?.buildings[type] || 0;
const workingLevel = type => homeIsOpen() ? townLevel(type) : 0;      // während eines Angriffs ruht alles
const townSize = ({ buildings }) => Object.values(buildings).reduce((sum, level) => sum + level, 0);
const townPlots = island => Math.min(Object.keys(TOWN).length, islandShape(island).length + 1);
const plotsUsed = () => Object.keys(game.home.buildings).length - (game.home.carried ? 1 : 0);

const goodsKind = island => { const kind = waterKind(island.x, island.y); return Object.hasOwn(GOOD_LANDS, kind) ? kind : 'grand'; };
const landGoods = island => Object.keys(GOODS).filter(good => island.kind || GOOD_LANDS[goodsKind(island)][good].includes(islandLandscape(island)));
const goodsText = island => landGoods(island).map(good => GOODS[good]).join(', ').replace(/, ([^,]+)$/, ' and $1');
// Am Einkommen lässt sich ablesen, ob eine Insel erobert oder nur die Flagge gehisst wurde: das Glück (TERRITORY_LUCK) reicht nie von einem zum anderen
const wasPeaceful = island => island.own.rate < TERRITORY_INCOME[islandArea(island)] * islandShape(island).length * (1 + PEACEFUL_INCOME) / 2;
const islandGoods = island => islandShape(island).length * (wasPeaceful(island) ? FLAG_GOODS : 1);
const goodsStock = good => tuned('goodsStock', myTerritories().filter(i => !i.enemy && landGoods(i).includes(good)).reduce((sum, i) => sum + islandGoods(i), 0), good);
const homeArea = () => islandArea(homeIsland());
const nextPrice = type => TOWN_PRICES[homeArea()][townLevel(type)];
const nextGoods = type => game.home.carried === type ? 0 : TOWN_GOODS[homeArea()][townLevel(type)];
const hasPlot = type => townLevel(type) > 0 || plotsUsed() < townPlots(homeIsland());
const canBuildTown = type => homeIsOpen() && tuned('townReady', true, townLevel(type) + 1) && townLevel(type) < TOWN_LEVELS && hasPlot(type) && game.berry >= nextPrice(type) && goodsStock(TOWN[type].good) >= nextGoods(type);

function buildTown(type) {
  if (!canBuildTown(type)) return;
  const { home } = game, { name } = TOWN[type], island = homeIsland();
  game.berry -= nextPrice(type);
  home.buildings[type] = townLevel(type) + 1;
  if (type === 'tavern' && home.buildings.tavern === 1) home.guestIn = 60e3;       // der erste Gast kommt schnell
  if (type === 'market') { restockMarket(); }
  if (type === 'shipyard' && island.services && !island.services.includes('shipyard')) island.services.push('shipyard');
  playSound('coin');
  playSound('townBuilt', .2);
  if (home.buildings[type] === TOWN_LEVELS) playSound('townDone', 1.1);
  townBuiltAt = performance.now();
  showToast(home.buildings[type] === 1 ? `${home.name} now has a ${name}!` : `The ${name} is now level ${home.buildings[type]}!`);
  afterDeal();
}
const statueLevel = () => game.home?.statue || 0;
const hasStatueSite = () => statueLevel() > 0 || homeArea() === 'newWorld' && Object.values(game.home.buildings).includes(TOWN_LEVELS);
const canBuildStatue = () => homeIsOpen() && hasStatueSite() && statueLevel() < STATUE_PRICES.length && game.berry >= STATUE_PRICES[statueLevel()];
function buildStatue() {
  if (!canBuildStatue()) return;
  const { home } = game;
  game.berry -= STATUE_PRICES[statueLevel()];
  home.statue = statueLevel() + 1;
  playSound('townBuilt');
  playSound('townDone', .9);
  townBuiltAt = performance.now();
  showToast(home.statue === 1 ? `A statue of ${game.crew.members[0].name} now stands in the harbor of ${home.name}!` : `Your statue is now made of ${STATUE_METALS[home.statue - 1].toLowerCase()}!`);
  afterDeal();
}
const STATUE_METALS = ['Bronze', 'Silver', 'Gold'];
function foundHome(island, name) {
  if (game.home || !island.own || island.enemy || !inMySea(island)) return;
  const pack = game.homePack;
  game.home = { name, island: island.name, buildings: pack ? { [pack.type]: pack.level } : {}, carried: pack ? pack.type : null, ...newOffersHome() };
  game.homePack = null;
  if (pack?.type === 'shipyard' && island.services && !island.services.includes('shipyard')) island.services.push('shipyard');
  playSound('homeFound');
  townBuiltAt = performance.now();
  showToast(`${name} is founded!${pack ? ` Your ${TOWN[pack.type].name} is already up and running.` : ''}`);
  afterDeal();
  openHome();
}

// ---------- Größere Städte ziehen Angreifer an ----------
const townDanger = island => isHome(island) ? tuned('townDanger', 1 + townSize(game.home) * TOWN_DANGER) : 1;
tune('safeAtk', (atk, island) => Math.round(atk * townDanger(island) / 10) * 10);
tune('raidTarget', (n, targets) => {
  const home = targets.findIndex(isHome);
  return home >= 0 && townDanger(targets[home]) > 1 && Math.random() < townSize(game.home) * TOWN_FAME ? home : n;
});
// Die stärkeren Angreifer dürfen keine Quelle für ATK sein: man lernt von ihnen kaum mehr als von gewöhnlichen
tune('battleGain', (gain, place, share) => !place.crew && place.own && townDanger(place) > 1 ? () => gainAtk(place.enemy.crew, share / townDanger(place) ** 3) : gain);

// ---------- Schmiede ----------
// weapon.unforged = ATK ohne die Schmiede. weapon.atk ist immer der Wert, der gerade zählt, deshalb muss sonst niemand davon wissen.
// Gerechnet wird jedes Mal von unforged aus, so kann der Aufschlag nie doppelt dazukommen, egal wohin die Waffe wandert.
function forgeWeapons(g) {
  const { home } = g, level = home && !g.islands.find(i => i.name === home.island)?.enemy ? home.buildings.forge || 0 : 0;
  let changed = false;
  for (const weapon of allWeapons(g)) {
    const plain = weapon.unforged ?? weapon.atk, atk = level ? Math.ceil(plain * (1 + FORGE_BONUS[level - 1]) - 1e-9) : plain;
    if (atk !== weapon.atk) changed = true;
    weapon.atk = atk;
    if (level) weapon.unforged = plain; else delete weapon.unforged;
  }
  return changed;
}
on('hud', () => {
  if (!forgeWeapons(game)) return;
  unsaved = true;
  updateHud();
  if (!$('crewPanel').hidden) showCrew(game);
});
tune('weaponTag', (tag, { atk, unforged }) => {
  if (unforged !== undefined) tag.title += ` (${atk - unforged} of it from your Forge)`;
  return tag;
});
const forgedAtk = () => allWeapons(game).reduce((sum, { atk, unforged = atk }) => sum + atk - unforged, 0);

// ---------- Werft ----------
// Der Rabatt gilt für alles, was am Schiff gebaut wird, aber nur in der eigenen Stadt
const yardLevel = () => atHome() ? workingLevel('shipyard') : 0;
tune('shipPrice', price => yardLevel() ? price * (1 - YARD_DISCOUNT[yardLevel() - 1]) : price);
tune('service', (content, service, island) => {
  const level = workingLevel('shipyard');
  if (service !== 'shipyard' || !level) return content;
  const less = `${Math.round(YARD_DISCOUNT[level - 1] * 100)}%`;
  return [isHome(island) ? element('p', 'fresh', yardLevel() ? `Your own Shipyard: all prices are already ${less} lower.` : `Your own Shipyard: sail here, and all prices are ${less} lower.`)
    : element('p', 'label', `Your Shipyard in ${game.home.name} is ${less} cheaper.`), ...content];
});

// ---------- Taverne und Schwarzmarkt ----------
on('tick', () => { if (!homePanel.hidden) for (const update of homeClocks) update(); });
function restockMarket() {
  game.home.offers = marketOffers();
  game.home.offersIn = MARKET_MS[townLevel('market') - 1];
  emit('newOffers');
}
on('tick', passed => {
  if (!homeIsOpen()) return;
  const { home } = game, tavern = townLevel('tavern'), market = townLevel('market');
  if (tavern && (home.guestIn -= passed) <= 0) {
    home.guestIn = GUEST_MS[tavern - 1];
    const guest = randomGuest(homeIsland(), tavern);
    home.guests = [...home.guests, guest].slice(-GUESTS_MAX);      // wer am längsten wartet, zieht weiter
    unsaved = true;
    if (homePanel.hidden || homeView !== 'tavern') {
      newGuests = true;
      playSound('guest');
      showToast(`Your Tavern in ${home.name} has a new guest: ${guest.name}, ${fullAtk(guest).toLocaleString('en-US')} ATK.`, 5000);
    }
    refreshHome();
  }
  if (market && (home.offersIn -= passed) <= 0) {
    restockMarket();
    unsaved = true;
    refreshHome();
  }
});
function randomGuest(island, level) {
  const [min, max] = islandAtkRange(island), times = GUEST_ATK[level - 1];
  const [fighter] = armSome([randomFighter(islandArea(island), [Math.round((min + max) / 2 * times), Math.round(max * times)])]);
  if (!fighter.role && Math.random() < GUEST_ROLE_CHANCE) fighter.role = pick(Object.keys(ROLES));
  return tuned('guest', { ...fighter, price: hirePrice(fullAtk(fighter)) }, island);
}
const guestPrice = guest => Math.round(tuned('guestPrice', typeof hireCost === 'function' ? hireCost(guest) : guest.price) / 1000) * 1000;
const offerPrice = offer => Math.round(tuned('marketPrice', offer.price) / 1000) * 1000;
const atHome = () => !!game.home && placeUnderShip() === homeIsland();
// choice aus recruitChoices (js/waiting.js), wenn an Bord kein Platz ist
function hireGuest(guest, choice) {
  if (!homeIsOpen() || !atHome() || !choice && crewIsFull() || !game.home.guests.includes(guest) || game.berry < guestPrice(guest)) return;
  playSound('coin');
  game.berry -= guestPrice(guest);
  game.home.guests = game.home.guests.filter(g => g !== guest);
  (choice?.add || addMember)(guest);
  showToast(`${guest.name} ${choice?.done || 'joined your crew'}!`);
  afterDeal();
}
// Gibt es einzigartige Früchte im Spiel (js/powers.js), verkauft der Schwarzmarkt eine, die noch niemand hat
const hasNamedFruits = () => typeof drawPower === 'function' && typeof freePowers === 'function';
function nameFruit(item, offers) {
  if (!hasNamedFruits()) return item;
  const taken = offers.map(o => o.item.power);
  for (let tries = 0; tries < 8; tries++) {
    const power = drawPower(game, item.fruit);
    if (power && !taken.includes(power)) return { ...item, power };
  }
  return { ...item, power: null };
}
function marketOffers() {
  const level = townLevel('market'), area = homeArea(), offers = [], luck = () => .9 + Math.random() * .2;
  const { offers: count, fruits } = tuned('market', { offers: level + 1, fruits: 1 });      // so viele Angebote, davon mindestens so viele Früchte
  for (let n = 0; n < count; n++) {
    if (n < fruits || n > 1 && Math.random() < MARKET_FRUIT_CHANCE) {
      const types = Array.from({ length: level }, randomFruit), item = nameFruit({ fruit: types.includes('logia') ? 'logia' : types[0], known: true }, offers);
      offers.push({ item, price: Math.round(MARKET_FRUIT_PRICE[item.fruit] * MARKET_AREA[area] * (item.power ? MARKET_NAMED : 1) * luck() / 1e5) * 1e5 });
    } else {
      const [min, max] = WEAPONS[area].atk, free = RARE_WEAPON_NAMES.filter(name => !offers.some(o => o.item.weapon?.name === name));
      const weapon = { name: pick(free), atk: randInt(Math.round(min + (max - min) * (level - 1) / 4), max) * RARE_WEAPON_ATK, rare: true };
      offers.push({ item: { weapon }, price: Math.round(weaponPrice(area, weapon) * MARKET_WEAPON_PRICE / 1e5) * 1e5 });
    }
  }
  return offers;
}
// Wurde eine einzigartige Frucht inzwischen woanders gefunden, liegt hier eine andere
function checkOffers() {
  if (!hasNamedFruits()) return;
  const { offers } = game.home;
  for (const offer of offers) {
    const { fruit, power } = offer.item;
    if (power && !freePowers(game, fruit).includes(power)) offer.item = nameFruit({ fruit, known: true }, offers.filter(o => o !== offer));
  }
}
function buyOffer(offer) {
  const { home } = game;
  checkOffers();
  if (!homeIsOpen() || !atHome() || !home.offers.includes(offer) || game.berry < offerPrice(offer) || bagIsFull()) return;
  playSound('coin');
  game.berry -= offerPrice(offer);
  home.offers = home.offers.filter(o => o !== offer);
  game.inventory.push(offer.item);
  showToast(`${offer.item.weapon ? offer.item.weapon.name : fruitTitle(offer.item)} is now in your inventory.`);
  afterDeal();
}
const fruitTitle = item => typeof fruitName === 'function' ? fruitName(item) : `${FRUITS[item.fruit].name} Devil Fruit`;

// ---------- Ein Meer für immer verlassen: die Stadt bleibt, ein Gebäude kommt mit ----------
let packChoice = null;
const bestBuilding = ({ buildings }) => Object.keys(buildings).sort((a, b) => buildings[b] - buildings[a])[0] || null;
function leaveTown(g, type = bestBuilding(g.home)) {
  const { home } = g, island = g.islands.find(i => i.name === home.island), level = home.buildings[type];
  if (island) g.oldHomes = [{ name: home.name, island: home.island, sea: regionName(island.x, island.y), kind: goodsKind(island), land: islandLandscape(island), buildings: { ...home.buildings } }, ...g.oldHomes].slice(0, OLD_HOMES_MAX);
  g.homePack = level ? { type, level } : null;
  emit('leaveTown', g, island && g.oldHomes[0]);
  g.home = null;
}
on('leaveSea', () => {
  hideHome();
  if (game.home) leaveTown(game, Object.hasOwn(game.home.buildings, packChoice) ? packChoice : undefined);
  packChoice = null;
});
on('crown', island => {      // nur bei sehr alten Spielständen: ein Kaiser setzt sich auf die Insel
  if (isHome(island)) { leaveTown(game); hideHome(); unsaved = true; }
});
tune('leaveView', view => {
  const { home, homePack } = game, box = element('div', 'farewell');
  if (!home) {
    if (!homePack) return view;
    box.append(element('p', '', `Your ${TOWN[homePack.type].name} (level ${homePack.level}) is still packed and comes with you.`));
    return box;
  }
  const types = Object.keys(home.buildings), list = element('div', 'picks'), hint = element('p', 'label'), stays = element('p', '');
  packChoice = bestBuilding(home);
  const rows = types.map(type => {
    const b = button('', true, () => { packChoice = type; draw(); }), head = element('b', '', TOWN[type].name);
    head.prepend(icon(type));
    b.append(head, element('span', '', `Level ${home.buildings[type]}`));
    list.append(b);
    return { type, b };
  });
  function draw() {
    for (const { type, b } of rows) {
      b.className = type === packChoice ? 'picked' : '';
      b.setAttribute('aria-pressed', type === packChoice);
    }
    const others = types.filter(type => type !== packChoice).map(type => TOWN[type].name);
    stays.textContent = `Stays here: ${[home.name, ...others].join(', ')}.`;
    hint.textContent = packChoice ? `Your ${TOWN[packChoice].name} keeps its level and needs no plot and no goods in your next home port.${home.buildings.forge && packChoice !== 'forge' ? ' Without the Forge, your weapons lose their bonus.' : ''}` : '';
  }
  draw();
  box.append(townPicture(home, homeIsland()), stays,
    ...(types.length ? [element('p', 'fresh', 'Choose the building that comes with you:'), list, hint] : [element('p', 'label', 'There is no building to take along yet.')]));
  return box;
});

// ---------- Bilder: kleine Zeichen ----------
Object.assign(ICONS, {
  statue: drawnIcon('.........kk.', '...kkkk.kwk.', '..kyyyykkwk.', '.kggggggkwk.', '..kyyyk.kwk.', '..kygGkkgGk.', '.kyyggggGk..', '.kygggGkk...', '..kygGk.....', '.kkkkkkkk...', '.klllsssk...', '.kkkkkkkk...'),
  tavern: drawnIcon('............', '..wwwwwww...', '.wywywywyw..', '.wwwwwwwwkk.', '.kyyyyyykttk', '.kygyygykk.k', '.kygyygyk..k', '.kygyygyk..k', '.kygyygykk.k', '.kygyygykttk', '.kgggggGkkk.', '..kkkkkkk...'),
  market: drawnIcon('.....kk.....', '....kVvk....', '...kVvvvk...', '..kVvvvvvk..', '.kVvwvvwvvk.', '.kVwvvvvwvk.', '.kvvvwwvvvk.', 'kkkkkkkkkkkk', 'kgyggyggyggk', '.kbbbkkbbbk.', '.kbtbkkbtbk.', '.kkkkkkkkkk.'),
  forge: drawnIcon('.......o....', '....o.oyo...', '...oyooyo...', '..kkkkkkkkk.', 'kkllllllllsk', 'klssssssssk.', '.kkssssssk..', '...kssssk...', '....kssk....', '...kssssk...', '..kddddddk..', '..kkkkkkkk..'),
  homeport: drawnIcon('.....kk.....', '....krrk.kk.', '...krrrrkkk.', '..krrppprrk.', '.krrpppprrrk', 'krrrrrrrrrrk', '.kaaaaaaaak.', '.kaAkkaCCak.', '.kaAbbaCCak.', '.kaAbbaaaak.', '.kkkkkkkkkk.', '..CcCcCcCc..'),
  rum: drawnIcon('............', '...kkkkkk...', '..kttttttk..', '.kgggggggGk.', '.kBtBttBtBk.', 'kBBtBttBtBbk', 'kBBtBttBtBbk', '.kBtBttBtBk.', '.kgggggggGk.', '..kbbbbbbk..', '...kkkkkk...', '............'),
  spices: drawnIcon('............', '....r.o.r...', '...rrooorr..', '..roorroorr.', '.kkkkkkkkkk.', '.kaaaaaaaAk.', 'kaaaaaaaaAAk', 'kaaAaaaaaAAk', 'kaaaaaAaaAAk', '.kaaaaaaAAk.', '..kkkkkkkk..', '............'),
  timber: drawnIcon('............', '....kkkkkk..', '...kttBBBBk.', '..ktaatBBBBk', '..ktatakBbk.', '.kkkttkkkkk.', 'kttkkkkttBBk', 'ktaatBktaatk', 'katatBktatak', 'kttttbkttttk', '.kkkkk.kkkk.', '............'),
  ore: drawnIcon('............', '.....kkk....', '....klssk...', '..kklsssdk..', '.klssossddk.', '.klsoyossdk.', 'klssosssgddk', 'klsssssgygdk', 'ksssosssgddk', 'kddoyoddddk.', '.kkkkkkkkk..', '............'),
});

// ---------- Bilder: die Stadt auf der Karte ----------
// Jede Stufe macht ein Gebäude höher, dazu kommen kleine Häuser, ein Leuchtturm und ein Turm mit goldenem Dach.
const MAP_HOUSES = {
  tavern: { wall: ['#fff0d0', '#efd9ae', '#c4a26c'], roof: ['#ff7a5c', '#d8402f', '#96241c'] },
  market: { wall: ['#e8d8f4', '#c9b0de', '#9476b4'], roof: ['#c07af0', '#8a3fd0', '#5a2494'] },
  shipyard: { wall: ['#d9ad74', '#b98a55', '#86592f'], roof: ['#6fb0ea', '#3a78bc', '#224e84'] },
  forge: { wall: ['#8a8f9c', '#646a78', '#40454f'], roof: ['#5a5360', '#3a3440', '#221d28'] },
  cottage: { wall: ['#fbf0d8', '#e6d4ae', '#bda578'], roof: ['#f0a060', '#d07838', '#96501f'] },
};
function mapHouse(p, fx, x, y, type, level) {
  const { wall, roof } = MAP_HOUSES[type], cottage = type === 'cottage', w = cottage ? 5 : 6 + level, h = cottage ? 3 : 2 + level * 3, left = x - (w >> 1), top = y + 1 - h;
  block(p, wall, left, y + 1, w, h);
  const high = cottage ? 3 : 3 + (level > 1 ? 1 : 0);
  if (type === 'market') {           // Kuppel
    for (let n = 0; n < high + 1; n++) { const half = Math.round(Math.sqrt(1 - (1 - n / (high + .5)) ** 2) * w / 2); p(roof[1], x - half, top - high - 1 + n, half * 2 + 1); p(roof[0], x - half, top - high - 1 + n, half); }
    p('#ffe07a', x, top - high - 3, 1, 2);
  } else for (let n = 0; n < high; n++) { const cut = high - 1 - n; p(roof[1], left - 1 + cut, top - high + n, w + 2 - cut * 2); p(roof[0], left - 1 + cut, top - high + n, Math.max(1, (w >> 1) - cut)); if (n === high - 1) p(roof[2], left - 1, top - 1, w + 2); }
  p('#4a2c17', x, y - 1, 1, 2);
  if (cottage) return windowAt(p, fx, left + 1, y - 1, 1, 1);
  for (let row = 0; row < level; row++) for (const wx of [left + 1, left + w - 2]) { const hot = type === 'forge'; p(hot ? '#ff8a2e' : '#33566f', wx, y - 1 - row * 3, 1, 2); fx.window(wx, y - 1 - row * 3, 1, 2, hot ? 'fire' : type === 'market' ? 'magic' : 'warm'); }
  if (type === 'forge') for (let n = 0; n < Math.min(2, level); n++) { p('#40454f', left + n * (w - 2), top - high - 2, 2, high + 2); fx.smoke(left + 1 + n * (w - 2), top - high - 2); }
  if (type === 'shipyard') { p('#5d3a1e', left + w, top - high - level, 1, h + high + level); p('#5d3a1e', left + w - 4, top - high - level, 6); p('#c4ccd6', left + w - 4, top - high - level + 1, 1, 2); }
  if (type === 'tavern' && level === 3) { p('#ffe07a', x, top - high - 2, 1, 2); fx.smoke(left + 1, top - high); }
}
function mapTower(p, fx, x, y, grand) {
  const h = grand ? 16 : 11;
  block(p, ['#fbf6ea', '#ddd3bf', '#a89d86'], x - 2, y + 1, 5, h);
  p(grand ? '#e8b83e' : '#3a78bc', x - 3, y - h, 7, 2); p(grand ? '#ffe07a' : '#6fb0ea', x - 2, y - h - 2, 5, 2); p(grand ? '#ffe07a' : '#6fb0ea', x, y - h - 4, 1, 2);
  for (let n = 2; n < h - 2; n += 4) windowAt(p, fx, x, y - n - 2);
  if (grand) fx.light(x, y - h, 60, 'warm');
}
function mapLighthouse(p, fx, x, y) {
  for (let n = 0; n < 11; n++) p(Math.floor(n / 3) % 2 ? '#d8463a' : '#f4efe4', x - 1, y - 10 + n, 3);
  p('#2b3440', x - 2, y - 11, 5); p('#fff3b0', x - 1, y - 13, 3, 2); p('#9c2c26', x - 1, y - 14, 3);
  fx.beam(x, y - 12);
}
tune('islandLook', (look, island) => isHome(island) ? look + Object.keys(TOWN).map(townLevel).join('') + statueLevel() : look);
tune('islandThings', (things, { island, w, h, at, beach, centers }) => {
  if (!isHome(island)) return things;
  const { buildings } = game.home, size = townSize(game.home), random = seeded(hashText(island.name) + 99);
  const wanted = [
    ...Object.keys(TOWN).filter(type => buildings[type]).map(type => ({ wide: 7 + buildings[type], draw: (p, x, y, _, fx) => mapHouse(p, fx, x, y, type, buildings[type]) })),
    ...(size >= 5 ? [{ wide: 7, draw: (p, x, y, _, fx) => mapTower(p, fx, x, y, size >= 9) }] : []),
    ...(statueLevel() ? [{ wide: 7, edge: true, draw: (p, x, y, _, fx) => {
      const [light, mid, dark] = STATUE_TONES[statueLevel() - 1];
      block(p, ['#d8d2c4', '#b0a894', '#7c7462'], x - 3, y + 1, 7, 4); p(mid, x - 1, y - 11, 3, 8); p(light, x - 1, y - 11, 1, 8); p(dark, x + 1, y - 7, 1, 4); p(dark, x - 2, y - 12, 5); p(light, x - 1, y - 14, 3, 2); p(light, x + 3, y - 15, 1, 6); p(mid, x + 2, y - 9);
      if (statueLevel() === 3) fx.light(x, y - 9, 50, 'warm');
    } }] : []),
    ...(size >= 3 ? [{ wide: 5, edge: true, draw: (p, x, y, _, fx) => mapLighthouse(p, fx, x, y) }] : []),
    ...Array.from({ length: 1 + Math.ceil(size * (centers.length > 1 ? .7 + centers.length * .2 : .6)) }, () => ({ wide: 6, loose: 3 + centers.length * 4, draw: (p, x, y, _, fx) => mapHouse(p, fx, x, y, 'cottage', 1) })),
  ];
  // Wahrzeichen auf großen Inseln bleiben stehen, auf kleinen weichen sie der Stadt
  const marks = centers.length > 1 ? things.filter(t => (t.room || 0) >= 9) : [], town = [];
  const mx = centers.reduce((sum, c) => sum + c[0], 0) / centers.length, my = centers.reduce((sum, c) => sum + c[1], 0) / centers.length;
  for (const thing of wanted) {
    let best = null, most = -Infinity;
    for (let tries = 0; tries < 260; tries++) {
      const x = Math.floor(random() * w), y = Math.floor(random() * h), half = thing.wide >> 1, shore = Math.min(at(x - half, y), at(x + half, y), at(x, y + 1));
      if (shore < beach - 1 || town.some(t => Math.abs(t.x - x) < (t.wide + thing.wide) / 2 && Math.abs(t.y - y) < 5) || marks.some(t => Math.abs(t.x - x) < t.room && y > t.y - 6 && y < t.y + 5)) continue;
      const far = Math.hypot(x - mx, (y - my) * 1.3), score = (thing.edge ? far - y * .3 : -far) + random() * (thing.loose || 7);
      if (score > most) { most = score; best = { x, y }; }
    }
    if (best) town.push({ ...best, ...thing, room: 1 });
  }
  // Was im Weg steht, wird unsichtbar statt entfernt: so behalten alle übrigen Pflanzen ihre Zufallszahlen und sehen aus wie vorher
  const none = () => {}, still = { smoke: none, window: none, light: none, beam: none, mill: none, fall: none, fire: none, wheel: none };
  return [...things.map(t => marks.includes(t) || town.every(b => Math.hypot(b.x - t.x, (b.y - t.y) * 1.2) > 8) && !(t.room > 3) ? t
    : { ...t, room: -8, draw: (p, x, y, r, fx) => t.draw(none, x, y, r, { ...still, biome: fx.biome, tiles: fx.tiles }) }), ...town];
});
// Goldener Rahmen und ein kleines Haus auf der Minikarte
on('miniBase', g => {
  const island = homeIsland();
  if (!island) return;
  const [cx, cy] = islandCenter(island), x = Math.round(cx) - 4, y = Math.round(cy) - 4, dot = (color, a, b, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x + a, y + b, w, h); };
  dot('#2a1a10', 0, 0, 9, 9); dot(island.enemy ? '#ff9a2e' : '#ffd84a', 1, 1, 7, 7);
  dot('#a3281c', 4, 2); dot('#a3281c', 3, 3, 3); dot('#a3281c', 2, 4, 5); dot('#2a1a10', 3, 5, 3, 2); dot('#ffd84a', 4, 6);
});

// ---------- Bilder: die Stadt im eigenen Fenster, von der Seite ----------
const TOWN_W = 344, TOWN_H = 132, TOWN_HORIZON = 60, TOWN_LINE = 112;      // Wasserlinie
// Drei Ebenen hintereinander: [links, rechts, hintere Kante, vordere Kante, Fuß der Mauer]
const TOWN_TIERS = [[110, 238, 60, 71, 79], [44, 296, 75, 87, 95], [18, 328, 90, 105, 113]];
const TOWN_SPOTS = { tavern: [76, 102], market: [146, 102], forge: [232, 85], shipyard: [282, 103] };
// Kleine Häuser in der Reihenfolge, in der die Stadt wächst
const TOWN_HOUSES = [[112, 101], [186, 101], [104, 84], [206, 102], [136, 84], [50, 101], [166, 84], [88, 85], [200, 84], [120, 84], [226, 102], [66, 84], [184, 84], [268, 84], [130, 68], [214, 68], [152, 83], [286, 85], [118, 69], [226, 69], [142, 69], [204, 69], [78, 83]];
const townArts = new Map();
function townArt({ island, kind, land, buildings, statue = 0, crowd = 0, charter = null }) {
  const id = [island, kind, land, statue, crowd, charter, ...Object.keys(TOWN).map(type => buildings[type] || 0)].join('|');
  if (!townArts.has(id)) {
    if (townArts.size > 12) townArts.clear();
    townArts.set(id, drawTown(island, land, buildings, statue, crowd, charter));
  }
  return townArts.get(id);
}
function gable(p, [light, mid, dark], x, y, w, h) {      // Dach über der Breite w, y = Unterkante
  for (let n = 0; n < h; n++) {
    const cut = Math.round((h - 1 - n) * (w / 2 - 1) / h);
    p(n === h - 1 ? dark : n % 3 === 2 ? mixColor(mid, dark, .35) : mid, x - 1 + cut, y - h + n, w + 2 - cut * 2);
    p(light, x - 1 + cut, y - h + n, Math.max(1, Math.round((w / 2 - cut) * .5)));
  }
}
function townHouse(p, fx, x, y, w, h, wall, roof, { door = true, color = 'warm' } = {}) {      // x = Mitte, y = Fuß
  const left = x - (w >> 1), high = Math.max(4, Math.round(w * .36));
  block(p, wall, left, y, w, h);
  p('rgba(60, 34, 16, .45)', left, y - h, w); p('rgba(60, 34, 16, .35)', left, y - 1, w);
  for (let floor = 0, top = y - h + 3; top + 3 < y - (floor ? 0 : -9); floor++, top += 7) {
    if (floor) p('rgba(60, 34, 16, .35)', left, top - 2, w);
    const count = Math.max(1, Math.floor((w - 2) / 6)), step = w / count;
    for (let n = 0; n < count; n++) { const wx = Math.round(left + step * (n + .5) - 1); if (top + 3 < y - 1) { p('rgba(60, 34, 16, .6)', wx - 1, top - 1, 4, 5); windowAt(p, fx, wx, top, 2, 3); fx.list.windows[fx.list.windows.length - 1].color = color; } }
  }
  if (door) { p('#3a2415', x - 2, y - 6, 4, 6); p('#7b4a24', x - 1, y - 5, 2, 5); }
  gable(p, roof, left, y - h, w, high);
  return y - h - high;               // Dachfirst
}
function townLamp(p, fx, x, y) { p('#2b2430', x, y - 9, 1, 9); p('#2b2430', x - 1, y - 12, 3, 1); p('#ffe08a', x - 1, y - 11, 3, 2); fx.window(x - 1, y - 11, 3, 2); }
function townDome(p, [light, mid, dark], x, y, r) {      // Zwiebelkuppel mit goldener Spitze
  for (let n = 0; n <= r; n++) { const half = Math.round(Math.sqrt(1 - (1 - n / r) ** 2) * r); p(mid, x - half, y - r + n, half * 2 + 1); p(light, x - half, y - r + n, Math.max(1, Math.round(half * .7))); p(dark, x + Math.ceil(half * .5), y - r + n, Math.max(1, half - Math.ceil(half * .5) + 1)); }
  p('#ffe07a', x, y - r - 5, 1, 5); p('#ffd84a', x - 1, y - r - 2, 3, 2);
}
function townCrane(p, x, y, h, side) {
  p('#5d3a1e', x, y - h, 3, h); p('#a8733c', x, y - h, 1, h);
  for (let n = 4; n < h - 3; n += 6) p('#3a2415', x, y - n, 3);
  lineOn(p, '#7b4a24', x + 1, y - h + 7, x + side * 13, y - h - 5); lineOn(p, '#a8733c', x + 1, y - h + 6, x + side * 13, y - h - 6);
  p('#2b2430', x + side * 13, y - h - 5, 1, 12); p('#c4ccd6', x + side * 13 - 1, y - h + 7, 3, 2);
}
function townTent(p, x, y, w, [a, b]) {
  p('#5d3a1e', x - (w >> 1) + 1, y - 7, 1, 7); p('#5d3a1e', x + (w >> 1) - 2, y - 7, 1, 7);
  p('#3a2415', x - (w >> 1) + 2, y - 4, w - 4, 4); p('#c99458', x - (w >> 1) + 2, y - 4, w - 4);
  for (let n = 0; n < w; n++) { const up = Math.round((1 - Math.abs(n / (w - 1) * 2 - 1)) * 5); p(Math.floor(n / 3) % 2 ? a : b, x - (w >> 1) + n, y - 9 - up, 1, up + 2 + (n % 3 === 1 ? 1 : 0)); }
}
const WALLS = { cream: ['#fdf0d2', '#ecd6ac', '#b99a68'], white: ['#ffffff', '#ebe6da', '#b8b0a0'], wood: ['#cf9a60', '#a8733c', '#714822'], stone: ['#c2c8d0', '#959daa', '#626a78'], coal: ['#8a8f9c', '#5e6472', '#383c48'], lilac: ['#efe2f8', '#cdb6e0', '#9678b4'] };
const ROOFS = { red: ['#ff8a68', '#d8432f', '#8f2018'], orange: ['#f8b878', '#dc8440', '#9a5220'], blue: ['#78b8f0', '#3f7fc4', '#234f86'], green: ['#8cd08a', '#4f9a58', '#2c6238'], slate: ['#8a92a4', '#5c6476', '#363c4a'], purple: ['#c88af4', '#8a3fd0', '#54208c'], gold: ['#fff0a0', '#e8b83e', '#9a6c1a'] };

// Die vier Gebäude, [x, y] ist die Mitte am Boden
const TOWN_DRAW = {
  tavern(p, fx, x, y, level) {
    const barrel = (bx, by) => { p('#5a3418', bx, by - 6, 5, 6); p('#a8733c', bx + 1, by - 6, 2, 6); p('#3a2415', bx, by - 5, 5); p('#3a2415', bx, by - 2, 5); };
    const mug = (mx, my, big) => {
      if (big) {      // ein riesiger Krug auf dem Dach
        const left = mx - 6;
        p('#4a2c17', left + 11, my + 4, 5, 9); p('#e8b83e', left + 11, my + 6, 3, 5);      // Henkel
        p('#4a2c17', left - 1, my + 2, 13, 13); p('#e8a52e', left, my + 3, 11, 11); p('#ffd84a', left + 1, my + 3, 8, 11);
        for (const n of [2, 5, 8]) p('#c9862a', left + n, my + 6, 1, 7);
        p('#4a2c17', left - 1, my - 1, 13, 4); p('#4a2c17', left + 1, my - 3, 9, 3); p('#ffffff', left, my, 11, 3); p('#ffffff', left + 2, my - 2, 7, 3); p('#ffffff', left + 1, my + 3, 2, 3); p('#dfe6ee', left, my + 2, 11);
        fx.window(left + 1, my + 5, 1, 7); fx.window(left + 3, my + 5, 2, 7); return fx.window(left + 6, my + 5, 2, 7);
      }
      p('#4a2c17', mx - 4, my - 1, 9, 9); p('#ffd84a', mx - 2, my + 2, 4, 5); p('#ffffff', mx - 2, my + 1, 4, 2); p('#ffd84a', mx + 2, my + 3, 1, 3);
      fx.window(mx - 2, my + 1, 4, 6);
    };
    if (level === 1) {
      townHouse(p, fx, x, y, 24, 11, WALLS.wood, ROOFS.red);
      p('#4a2c17', x + 15, y - 17, 1, 17); mug(x + 18, y - 17); barrel(x - 19, y); barrel(x - 17, y - 5);
    } else if (level === 2) {
      townHouse(p, fx, x + 15, y, 18, 10, WALLS.wood, ROOFS.orange, { door: false });
      p('#8d8278', x - 15, y - 35, 4, 12); fx.smoke(x - 13, y - 36);
      townHouse(p, fx, x - 5, y, 28, 19, WALLS.cream, ROOFS.red);
      p('#7b4a24', x - 21, y - 11, 32, 2); for (let n = 0; n < 32; n += 4) p('#7b4a24', x - 21 + n, y - 14, 1, 3);      // Balkon
      mug(x - 5, y - 31); barrel(x - 26, y); townLamp(p, fx, x + 27, y);
    } else {
      p('#8d8278', x + 14, y - 49, 4, 14); fx.smoke(x + 16, y - 50);
      townHouse(p, fx, x + 17, y, 18, 19, WALLS.cream, ROOFS.orange, { door: false });
      const top = townHouse(p, fx, x - 19, y, 13, 34, WALLS.cream, ROOFS.red, { door: false });
      p('#ffe07a', x - 19, top - 5, 1, 6); p('#d8322a', x - 18, top - 5, 5, 3);
      townHouse(p, fx, x, y, 28, 26, WALLS.cream, ROOFS.red);
      p('#7b4a24', x - 15, y - 11, 30, 2); for (let n = 0; n < 30; n += 4) p('#7b4a24', x - 15 + n, y - 14, 1, 3);
      mug(x, y - 47, true);
      for (const tx of [-27, 29]) { p('#5d3a1e', x + tx, y - 9, 1, 9); for (let n = 0; n < 4; n++) p(n % 2 ? '#ffffff' : '#e8503c', x + tx - 1 - n, y - 12 + n, 3 + n * 2); p('#a8733c', x + tx - 3, y - 4, 7); }
      for (let n = -26; n <= 28; n += 6) { const dy = Math.round(Math.sin((n + 26) / 54 * Math.PI * 2) ** 2 * 3); p(['#ffd84a', '#ff8a5c', '#8cf0a0'][Math.abs(n) % 3], x + n, y - 17 + dy, 2, 2); fx.window(x + n, y - 17 + dy, 2, 2); }
      fx.light(x, y - 14, 62, 'warm');
    }
  },
  market(p, fx, x, y, level) {
    const lantern = (lx, ly) => { p('#2b2430', lx, ly - 2, 1, 2); p('#e080ff', lx - 1, ly, 3, 4); fx.window(lx - 1, ly, 3, 4, 'magic'); };
    const crates = cx => { p('#714822', cx, y - 5, 6, 5); p('#c99458', cx, y - 5, 6); p('#714822', cx + 1, y - 9, 5, 4); p('#c99458', cx + 1, y - 9, 5); };
    const stripes = ['#8a3fd0', '#f4e6ff'];
    if (level === 1) { townTent(p, x - 9, y, 17, stripes); townTent(p, x + 9, y, 15, ['#54208c', '#ffd84a']); crates(x - 24); lantern(x, y - 13); fx.light(x, y - 6, 40, 'magic'); }
    else if (level === 2) {
      block(p, WALLS.lilac, x - 14, y, 28, 16); p('#54208c', x - 15, y - 17, 30, 2);
      for (const dx of [-10, -2, 6]) { p('#2a1240', x + dx, y - 11, 5, 11); p('#2a1240', x + dx + 1, y - 12, 3); fx.window(x + dx + 1, y - 9, 3, 9, 'magic'); }
      townDome(p, ROOFS.purple, x, y - 17, 10);
      townTent(p, x - 22, y, 14, stripes); townTent(p, x + 21, y, 13, ['#54208c', '#ffd84a']); lantern(x - 16, y - 15); lantern(x + 15, y - 15); fx.light(x, y - 12, 56, 'magic');
    } else {
      for (const dx of [-23, 22]) { block(p, WALLS.lilac, x + dx - 2, y, 6, 32); p('#ffd84a', x + dx - 3, y - 33, 8, 2); townDome(p, ROOFS.gold, x + dx, y - 33, 4); for (const n of [8, 17, 26]) { p('#2a1240', x + dx, y - n, 2, 4); fx.window(x + dx, y - n, 2, 4, 'magic'); } }
      block(p, WALLS.lilac, x - 18, y, 37, 20); p('#ffd84a', x - 19, y - 21, 39, 2);
      for (const dx of [-15, -8, 5, 12]) { p('#2a1240', x + dx, y - 14, 4, 6); p('#2a1240', x + dx + 1, y - 15, 2); fx.window(x + dx, y - 14, 4, 6, 'magic'); }
      p('#2a1240', x - 3, y - 14, 7, 14); p('#2a1240', x - 2, y - 15, 5); fx.window(x - 2, y - 13, 5, 13, 'magic');
      townDome(p, ROOFS.gold, x - 12, y - 21, 6); townDome(p, ROOFS.gold, x + 12, y - 21, 6); townDome(p, ROOFS.purple, x, y - 21, 13);
      p('#54208c', x - 17, y - 7, 11, 2); p('#54208c', x + 6, y - 7, 11, 2); crates(x + 8); lantern(x - 12, y - 6); lantern(x + 18, y - 17); lantern(x - 19, y - 17);
      fx.light(x, y - 18, 78, 'magic');
    }
  },
  shipyard(p, fx, x, y, level) {
    // Helling mit einem Schiff, das mit jeder Stufe weiter fertig ist
    const sx = x + 10, base = y + 5, long = [22, 28, 36][level - 1];
    p('#5d3a1e', sx - 2, base, long + 8, 2); p('#a8733c', sx - 2, base, long + 8);
    for (let n = 0; n < long; n++) {
      const u = n / (long - 1), up = Math.round((u * 2 - 1) ** 2 * 4), deep = 6 + level * 2 - Math.round(Math.abs(u * 2 - 1) ** 3 * 4);
      if (level === 1 ? n % 4 === 0 : true) p(level === 1 ? '#c99458' : n % 5 ? '#8f592d' : '#714822', sx + n, base - deep - up + 1, level === 1 ? 2 : 1, deep);
      if (level > 1) p('#e0b04a', sx + n, base - deep - up + 1);
    }
    if (level === 1) p('#714822', sx, base - 1, long, 1);
    if (level === 3) for (const [mx, mh] of [[9, 26], [24, 32]]) {
      p('#7b522c', sx + mx, base - 10 - mh, 2, mh); p('#4a2c17', sx + mx - 7, base - 4 - mh, 16); p('#4a2c17', sx + mx - 8, base - 21, 18);
      for (let n = 0; n < mh - 19; n++) p(n % 5 === 4 ? '#d3c19b' : '#fffaf0', sx + mx - 6 - (n >> 3), base - 3 - mh + n, 14 + (n >> 2));
    }
    if (level === 1) { townHouse(p, fx, x - 9, y, 20, 10, WALLS.wood, ROOFS.blue); p('#a8733c', x + 3, y - 3, 7, 3); p('#c99458', x + 3, y - 3, 7); }
    else {
      const w = level === 2 ? 28 : 32, h = level === 2 ? 16 : 24;
      if (level === 3) townHouse(p, fx, x - 24, y, 18, 15, WALLS.wood, ROOFS.blue, { door: false });
      townHouse(p, fx, x - 9, y, w, h, WALLS.wood, ROOFS.blue, { door: false });
      p('#2b1a10', x - 16, y - 10, 14, 10); fx.window(x - 14, y - 8, 10, 7); p('#c99458', x - 14, y - 3, 9, 3);      // offenes Tor
      townCrane(p, x + 8, y + 2, level === 2 ? 30 : 40, 1);
      if (level === 3) { townCrane(p, x + 44, y + 5, 28, -1); fx.light(x, y - 10, 58, 'warm'); }
    }
  },
  forge(p, fx, x, y, level) {
    const chimney = (cx, h, w = 4) => { block(p, WALLS.coal, cx, y, w, h); p('#23252e', cx - 1, y - h - 1, w + 2, 2); fx.smoke(cx + (w >> 1), y - h - 2, level > 1 ? 'ash' : 'hut'); };
    const fire = (fx0, fy, w, h) => { p('#7a2416', fx0 - 1, fy - 1, w + 2, h + 1); p('#ff6a1e', fx0, fy, w, h); p('#ffd05a', fx0 + 1, fy + (h >> 1), Math.max(1, w - 2), h - (h >> 1)); fx.window(fx0, fy, w, h, 'fire'); };
    if (level === 1) { chimney(x + 6, 23); townHouse(p, fx, x, y, 22, 11, WALLS.stone, ROOFS.slate, { door: false, color: 'fire' }); fire(x - 3, y - 6, 6, 6); fx.light(x, y - 4, 34, 'fire'); }
    else if (level === 2) {
      chimney(x + 11, 32, 5); chimney(x - 15, 27);
      townHouse(p, fx, x, y, 32, 16, WALLS.stone, ROOFS.slate, { door: false, color: 'fire' });
      fire(x - 9, y - 7, 7, 7); fire(x + 3, y - 7, 7, 7); fx.light(x, y - 6, 50, 'fire');
    } else {
      chimney(x - 20, 37, 5); chimney(x + 17, 42, 6);
      for (let n = 0; n < 40; n++) { const half = 7 + Math.round((n / 39) ** 2 * 6); block(p, WALLS.coal, x - half, y - 39 + n, half * 2 + 1, 1); }      // Hochofen
      p('#23252e', x - 9, y - 42, 19, 3); p('#ff6a1e', x - 6, y - 43, 13, 2); p('#ffd05a', x - 3, y - 44, 7, 2); fx.window(x - 6, y - 44, 13, 3, 'fire');
      for (const [dx, dy, dh] of [[-4, -33, 9], [3, -28, 11], [-1, -21, 7]]) { p('#ff6a1e', x + dx, y + dy, 1, dh); p('#ffd05a', x + dx, y + dy + 2, 1, 2); fx.window(x + dx, y + dy, 1, dh, 'fire'); }
      fire(x - 4, y - 9, 9, 9);
      townHouse(p, fx, x - 17, y, 15, 12, WALLS.stone, ROOFS.slate, { door: false, color: 'fire' }); townHouse(p, fx, x + 17, y, 14, 10, WALLS.stone, ROOFS.slate, { door: false, color: 'fire' });
      fx.light(x, y - 40, 60, 'fire'); fx.light(x, y - 6, 60, 'fire');
    }
  },
};
// Mitte auf dem Hügel: Zelt, Rathaus, Burg, Burg mit goldenen Dächern
function townHall(p, fx, x, y, size) {
  if (size < 2) {
    for (let n = 0; n < 9; n++) { p('#e8dcc0', x - 1 - n, y - 9 + n, n + 1); p('#b3a17c', x, y - 9 + n, n + 1); }
    p('#3a2415', x - 1, y - 5, 3, 5); fx.window(x - 1, y - 4, 3, 4); fx.fire(x + 15, y); fx.smoke(x + 15, y - 5);
    return y - 10;
  }
  if (size < 5) return townHouse(p, fx, x, y, 22, 13, WALLS.white, ROOFS.green);
  const rich = size >= 9, roof = rich ? ROOFS.gold : ROOFS.blue, wide = rich ? 17 : 13, high = rich ? 30 : 23;
  const tower = (tx, w, h) => {
    block(p, WALLS.white, tx - (w >> 1), y, w, h); for (let n = 0; n < w; n += 2) p('#ebe6da', tx - (w >> 1) + n, y - h - 1);
    gable(p, roof, tx - (w >> 1), y - h - 1, w, w + 2);
    for (let n = 5; n < h - 3; n += 7) windowAt(p, fx, tx, y - h + n - 1, 1, 3);
    return y - h - w - 3;
  };
  block(p, WALLS.white, x - wide, y, wide * 2 + 1, rich ? 15 : 11);
  for (let n = -wide; n < wide; n += 4) p('#ebe6da', x + n, y - (rich ? 17 : 13), 2, 2);
  for (const dx of rich ? [-11, -6, 6, 11] : [-7, 7]) windowAt(p, fx, x + dx, y - 8, 2, 4);
  tower(x - wide, 7, high - 9); tower(x + wide, 7, high - 9);
  const top = tower(x, 11, high);
  p('#4a2c17', x - 2, y - 7, 5, 7); p('#ffd84a', x - 2, y - 8, 5); p('#fffbe0', x - 2, y - high + 11, 5, 5); p('#3a2415', x, y - high + 12, 1, 2); p('#3a2415', x, y - high + 13, 2); fx.window(x - 2, y - high + 11, 5, 5);
  if (rich) fx.light(x, y - 24, 90, 'warm');
  return top;
}
const STATUE_TONES = [['#e8a868', '#b87440', '#744020'], ['#f8fcff', '#c0ccda', '#7c8a9e'], ['#fff4a8', '#f0bc38', '#a06c18']];
const STATUE_SHAPE = ['..........w', '...www....w', '..wwwww...w', '.ddddddd..w', '...www....w', '...wmw....w', '...mmd...wm', '..wmmmm.wmm', '.wwmmmmwmd.', '.wmmmmmmd..', '.wmwmmdd...', '.wm.mmd....', '.wm.ddd....', '..wwmmmd...', '..wmmmmdd..', '..wmmdmmd..', '..wm..mmd..', '..wm...md..', '..wm...md..', '.wwm..wmd..'];
function drawStatue(p, fx, x, y, level) {
  const [w, m, d] = STATUE_TONES[level - 1], tones = { w, m, d }, s = level === 3 ? 2 : 1, high = [5, 14, 6][level - 1], wide = [13, 15, 21][level - 1], left = x - (wide >> 1), top = y - 3 - high - STATUE_SHAPE.length * s;
  p('#5a5448', left - 2, y - 3, wide + 4, 5); p('#8a8272', left - 2, y - 3, wide + 4, 2); p('#6e6758', left, y - 4, wide);      // Felsen im Wasser
  block(p, ['#e4dece', '#bcb4a0', '#847b68'], left + 1, y - 3, wide - 2, high); p('#f4eee0', left, y - 3 - high, wide, 2);
  p(m, x - 2, y - 1 - high + (high >> 1), 5, 2);
  STATUE_SHAPE.forEach((row, dy) => [...row].forEach((c, dx) => tones[c] && p(tones[c], x - 5 * s + dx * s, top + dy * s, s, s)));
  if (level > 1) { fx.window(left + 1, y - 5, 2, 2, 'fire'); fx.window(left + wide - 3, y - 5, 2, 2, 'fire'); }
  fx.light(x, y - 24, [24, 34, 60][level - 1], 'warm');
}
// crowd: so viele Häuser mehr, charter: Art der Stadt, beides aus js/ashore.js
function drawTown(name, land, buildings, statue, crowd, charter) {
  const biome = BIOMES[land], size = townSize({ buildings }), random = seeded(hashText(name) + 5), noise = makeNoise(random, 48, 16), fx = newEffects(biome, 6);
  const paved = size >= 2 ? size >= 6 ? 2 : 1 : 0;       // so viele Ebenen haben schon Pflaster und Mauern
  const tone = { ground: biome.ground.map(ink), rim: ink(mixColor(biome.ground[2], '#fffbe0', .35)), side: ink(biome.side), deep: ink(mixColor(biome.side, '#000000', .25)), sand: biome.sand.map(ink), wet: ink(mixColor(biome.sand[1], biome.cliff, .6)), cliff: ink(biome.cliff),
    pave: ['#cbbfa6', '#b8ab90', '#a3967c'].map(ink), wall: ['#a89c86', '#8f8470', '#74695a'].map(ink), flowers: biome.flowers.map(ink) };
  const ground = pixelArt(TOWN_W, TOWN_H, (x, y) => {
    for (let tier = 0; tier < 3; tier++) {
      const [left, right, back, front, foot] = TOWN_TIERS[tier], edge = Math.min(x - left, right - x), rough = (noise(x / 9, tier * 4) - .5) * 5;
      if (edge < 0) continue;
      const round = Math.max(0, 14 - edge) ** 2 / 16, top = back + rough + round, brink = front + round * .35 + (tier < 2 ? rough * .3 : 0);
      if (y < top || y > foot) continue;
      const stony = tier > 2 - paved, n = noise(x / 4 + 9, y / 3 + tier * 5) + dither(x, y) * .15;
      if (y <= brink) {
        if (y < top + 1 && !stony) return tone.rim;
        if (stony && y > brink - (tier === 2 ? 11 : 5)) return tone.pave[(y + (x >> 2)) % 4 === 0 ? 2 : (x + y * 3) % 7 === 0 ? 1 : n > .5 ? 0 : 1];
        if (tier === 2 && edge < 16) return tone.sand[n < .5 ? 0 : 1];
        return random() < .012 ? tone.flowers[x % tone.flowers.length] : tone.ground[n < .38 ? 0 : n < .7 ? 1 : 2];
      }
      if (stony) return (y - Math.ceil(brink)) % 3 === 0 || (x + ((y - Math.ceil(brink)) / 3 | 0) * 4) % 8 === 0 ? tone.wall[2] : tone.wall[n > .5 ? 0 : 1];
      if (tier === 2) return y > foot - 2 ? tone.cliff : edge < 20 || n > .55 ? tone.sand[1] : tone.wet;
      return n > .56 ? tone.side : tone.deep;
    }
    return 0;
  });
  let flag = null;
  const land2 = sprite(p => {
    // Treppen zwischen den Ebenen
    for (const [x, y, h] of [[176, 70, 10], [172, 86, 11]]) for (let n = 0; n < h; n++) p(n % 2 ? '#d8ccb4' : '#a3967c', x - 1, y + n, 9);
    const things = [], add = (x, y, draw) => things.push({ x, y, draw });
    // Ein Wahrzeichen der Landschaft und ihre Pflanzen, die mit jeder Stufe Häusern weichen
    const mark = LANDMARKS[biome.marks.find(m => ['volcano', 'snowPeak', 'pyramid', 'pagoda', 'giantMushroom', 'crystals', 'temple', 'giantTree', 'waterfall', 'laughingSkull', 'statues'].includes(m)) || 'windmill'];
    add(size < 5 ? 218 : 262, size < 5 ? 69 : 82, (x, y) => mark.draw(p, x, y, seeded(7), fx));
    for (const [type, [x, y]] of Object.entries(TOWN_SPOTS)) {
      const level = buildings[type];
      if (level) add(x, y, () => TOWN_DRAW[type](p, fx, x, y, level));
      else add(x, y, () => { p('#7b4a24', x, y - 8, 1, 8); p('#c99458', x - 4, y - 11, 9, 5); p('#714822', x - 2, y - 9, 5); for (const dx of [-13, 12]) { p('#7b4a24', x + dx, y - 3, 1, 3); p('#ffffff', x + dx, y - 4); } });      // freier Bauplatz
    }
    const roofs = [ROOFS.red, ROOFS.orange, ROOFS.blue, ROOFS.green, ROOFS.slate], walls = [WALLS.cream, WALLS.white, WALLS.wood], big = TOWN_SPOTS;
    const wide = level => level ? 15 + level * 6 : 0, free = TOWN_HOUSES.filter(([x, y]) => Object.entries(big).every(([type, [bx, by]]) => Math.abs(bx - x) > wide(buildings[type]) / 1.2 || Math.abs(by - y) > 6));
    const houses = free.slice(0, 2 + Math.round(size * 1.75) + crowd);
    houses.forEach(([x, y], n) => {
      const luck = seeded(hashText(name) + n * 31), roof = pickWith(luck, roofs), wall = pickWith(luck, walls), tall = size > 3 + n * .5 ? 16 : 9, w = 12 + Math.floor(luck() * 4);
      add(x, y, () => { if (n % 3 === 0) { p('#8d8278', x + 2, y - tall - 8, 3, 6); fx.smoke(x + 3, y - tall - 8); } townHouse(p, fx, x, y, w, tall, wall, roof); });
    });
    const luck = seeded(hashText(name) + 11);
    for (let n = 0; n < 44; n++) {
      const [left, right, back, front] = TOWN_TIERS[n % 3], x = Math.round(left + 14 + luck() * (right - left - 28)), y = Math.round(back + 7 + luck() * (front - back - 8));
      if (things.some(t => Math.abs(t.x - x) < (Object.values(TOWN_SPOTS).some(([sx, sy]) => sx === t.x && sy === t.y) ? 19 : 9) && Math.abs(t.y - y) < 13) || Math.abs(x - 176) < 16) continue;
      const plant = PLANTS[pickWith(luck, biome.plants)];
      add(x, y, () => plant(p, x, y, luck, fx));
    }
    add(176, 68, () => { const top = townHall(p, fx, 176, 68, size); flag = [176, top]; });
    if (size >= 3) add(30, 103, () => LANDMARKS.lighthouse.draw(p, 30, 103, luck, fx));
    things.sort((a, b) => a.y - b.y);
    for (const { x, y, draw } of things) draw(x, y);
    if (statue) drawStatue(p, fx, 331, 124, statue);
    // Laternen am Kai, Stege, bunte Wimpel über dem Platz
    if (paved) for (let n = 0; n < 2 + size; n++) { const x = Math.round(50 + n * 214 / (1 + size)); townLamp(p, fx, x, 107); }
    for (const [x, from] of [[104, 0], [206, 3], [60, 6]]) if (size >= from) {
      for (let n = 0; n < 15; n++) { p(n % 3 === 2 ? '#7b522c' : '#b98a55', x - 4 - (n >> 2), 106 + n, 9 + (n >> 1)); }
      p('#4a2c17', x - 8, 114, 2, 9); p('#4a2c17', x + 7, 114, 2, 9);
    }
    emit('townDecor', p, fx, charter);
    if (size >= 8) for (const [x0, x1, y] of [[100, 172, 78], [180, 250, 78]]) for (let n = 0; n <= x1 - x0; n++) {
      const dy = Math.round(Math.sin(n / (x1 - x0) * Math.PI) * 6);
      p('#3a2415', x0 + n, y + dy); if (n % 7 === 3) { p(['#ff6a5c', '#ffd84a', '#6fd0f0', '#8cf0a0'][(n / 7 | 0) % 4], x0 + n, y + dy + 1, 3, 3); fx.window(x0 + n, y + dy + 1, 3, 2); }
    }
  }, TOWN_W, TOWN_H);
  const art = makeCanvas(TOWN_W, TOWN_H), g = art.getContext('2d');
  g.drawImage(ground, 0, 0);
  g.drawImage(land2, 0, 0);
  const lamps = sprite(p => { for (const l of fx.list.windows) p(LAMP_COLORS[l.color], l.x, l.y, l.w, l.h); }, TOWN_W, TOWN_H), glowing = makeCanvas(TOWN_W, TOWN_H), s = glowing.getContext('2d');
  s.globalCompositeOperation = 'lighter';
  for (const [spots, power] of [[fx.list.windows, .075], [fx.list.lights, .2]]) for (const l of spots) { const r = l.r ? l.r * .8 : 9 + l.w + l.h; s.globalAlpha = power; s.drawImage(GLOWS[l.color], l.x - r, l.y - r, r * 2, r * 2); }
  return { art, lamps, glowing, fx: fx.list, flag, size, tinted: {} };
}
const TOWN_TINTS = { night: 'rgba(12, 18, 62, .64)', dusk: 'rgba(96, 40, 90, .34)', storm: 'rgba(22, 30, 46, .46)', dawn: 'rgba(255, 176, 150, .16)' };
const TOWN_LAMPS = { night: 1, dusk: .75, storm: .8, dawn: .25 };
function tintedTown(town, mood) {
  return town.tinted[mood] ||= (() => {
    const c = makeCanvas(TOWN_W, TOWN_H), g = c.getContext('2d');
    g.drawImage(town.art, 0, 0);
    if (TOWN_TINTS[mood]) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = TOWN_TINTS[mood]; g.fillRect(0, 0, TOWN_W, TOWN_H); }
    return c;
  })();
}
// Die Beschreibung einer Stadt zum Malen, aus der eigenen Insel oder aus game.oldHomes
const townOf = (home, island) => tuned('townLook', { island: home.island, buildings: home.buildings, statue: home.statue, kind: home.kind || goodsKind(island), land: home.land || islandLandscape(island) }, home);
let townBuiltAt = -1e9;              // danach gibt es ein kleines Feuerwerk
const FIREWORK_MS = 4500;
// attacked: Piraten im Hafen · ship: Schiffsstufe, wenn das eigene Schiff hier liegt, sonst null
function paintTown(g, look, now, mood, { attacked = null, ship = null, since = Infinity } = {}) {
  const town = townArt(look), { size, fx, flag } = town, lamp = attacked ? (TOWN_LAMPS[mood] || 0) * .35 : TOWN_LAMPS[mood] || 0, art = tintedTown(town, mood), night = mood === 'night';
  g.imageSmoothingEnabled = false;
  g.globalAlpha = 1;
  drawScenery(g, scenery(mood, look.kind, TOWN_W, TOWN_H, TOWN_HORIZON), now, 14);
  // Schiffe: das eigene ankert links hinter der Stadt, damit es sie nie verdeckt. Dazu kommen Händler, je größer die Stadt, desto mehr
  const boat = (owner, level, x, line, flip, shade) => {
    const base = shipArts[owner][level].side, image = base.pose ? base.pose(0, Math.floor(now / 520) % 2) : base, y = Math.round(line - image.height + 5 + Math.sin(now / 640 + x) * 1.2);
    g.save();
    g.beginPath(); g.rect(0, 0, TOWN_W, line); g.clip();
    g.translate(Math.round(x + image.width / 2), y);
    if (flip) g.scale(-1, 1);
    if (shade) g.filter = shade;
    g.drawImage(image, -Math.floor(image.width / 2), 0);
    g.restore();
    g.fillStyle = 'rgba(255, 255, 255, .7)';
    for (let n = 6; n < image.width - 8; n += 5) if ((n + Math.floor(now / 200)) % 3) g.fillRect(Math.round(x + n), line - 1, 3, 1);
    if (lamp) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = lamp * .5; g.drawImage(GLOWS.warm, x + (flip ? image.width - 10 : 8) - 16, line - 26, 32, 32); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  };
  const dark = { night: 'brightness(.5)', storm: 'brightness(.65)', dusk: 'brightness(.8)' }[mood];
  if (!attacked) {
    if (ship !== null) boat('player', ship, [8, 0, -4][ship], 91, false, dark);
    if (size >= 8 && !look.statue) boat('merchants', 1, 298, 89, true, dark);
  }
  // Spiegelbild, von den Wellen verzerrt
  for (let r = 0; r < TOWN_H - TOWN_LINE; r++) {
    const row = TOWN_LINE - 1 - r * 2, shift = Math.round(Math.sin(now / 420 + r * .8) * (1 + r * .1));
    g.globalAlpha = .34;
    g.drawImage(art, 0, row, TOWN_W, 1, shift, TOWN_LINE + r, TOWN_W, 1);
    if (lamp) { g.globalAlpha = lamp * .5; g.drawImage(town.lamps, 0, row, TOWN_W, 2, shift, TOWN_LINE + r, TOWN_W, 1); }
  }
  g.globalAlpha = 1;
  g.drawImage(art, 0, 0);
  g.fillStyle = 'rgba(255, 255, 255, .75)';          // Brandung am Kai
  for (let x = 24; x < 322; x += 5) if ((x * 3 + Math.floor(now / 260)) % 4) g.fillRect(x, TOWN_LINE + 1 + (x + Math.floor(now / 520)) % 2, 3, 1);
  // Leute am Kai, bei einem Angriff sind alle in den Häusern
  if (!attacked) for (let n = 0; n < Math.min(14, 1 + size); n++) {
    const speed = 5200 + n * 1370 % 4100, walk = (now / speed / 6 + luckAt(n, 3, 7)) % 2, there = walk < 1 ? walk : 2 - walk, x = Math.round(48 + n * 53 % 150 + there * (40 + n * 17 % 60)), y = 104 + n % 3, step = Math.floor(now / 220 + n) % 2;
    g.globalAlpha = night ? .75 : 1;
    g.fillStyle = ['#d8402f', '#3f7fc4', '#e8b83e', '#4f9a58', '#8a3fd0', '#f4ecdf'][n % 6]; g.fillRect(x, y - 3, 2, 2);
    g.fillStyle = '#f6cfa8'; g.fillRect(x, y - 5, 2, 2);
    g.fillStyle = '#2c2030'; g.fillRect(x + step, y - 1, 1, 1); g.fillRect(x + 1 - step, y - 1, 1, step ? 1 : 0);
  }
  g.globalAlpha = 1;
  drawIslandLife(g, { ...fx, fires: attacked ? [...fx.fires, { x: 120, y: 84 }, { x: 196, y: 101 }, { x: 62, y: 84 }] : fx.fires, smoke: attacked ? [...fx.smoke, { x: 120, y: 78, kind: 'ash' }, { x: 196, y: 95, kind: 'ash' }] : fx.smoke }, 0, 0, now);
  if (flag) g.drawImage(FLAGS.own[Math.floor(now / 170) % 4], flag[0] - 3, flag[1] - 25);
  if (lamp) {
    const flicker = calmMotion.matches ? 1 : .94 + Math.sin(now / 210) * .06;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = lamp * flicker;
    g.drawImage(town.glowing, 0, 0);
    if (night && size >= 3 && !attacked) {           // Leuchtturm
      const swing = Math.sin(now / 1900);
      g.fillStyle = 'rgba(255, 236, 170, .16)';
      for (const [long, wide] of [[260, 26], [180, 14]]) { g.beginPath(); g.moveTo(30, 81); g.lineTo(30 + swing * long, 60 - wide); g.lineTo(30 + swing * long, 60 + wide); g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = lamp;
    g.drawImage(town.lamps, 0, 0);
    g.globalAlpha = 1;
  }
  if (attacked) {
    boat(attacked, 1, look.statue ? 252 : 262, 126, true, dark);
    boat(attacked, 0, 226, 131, true, dark);
    if (!calmMotion.matches) for (let n = 0; n < 3; n++) {
      const t = (now / 1500 + n / 3) % 1, x = 262 - t * (90 + n * 40), y = 106 - Math.sin(t * Math.PI) * 34;
      g.fillStyle = '#17151a'; g.fillRect(Math.round(x), Math.round(y), 3, 3);
      if (t < .12) { g.fillStyle = '#ffe08a'; g.fillRect(259, 104, 7, 4); }
      if (t > .93) { g.fillStyle = '#ffb52e'; g.fillRect(Math.round(x) - 4, Math.round(y) - 3, 10, 8); g.fillStyle = '#fff3c0'; g.fillRect(Math.round(x) - 2, Math.round(y) - 1, 6, 4); }
    }
  } else if (size >= 4 || look.merchant) boat('merchants', 0, 226, 127, true, dark);
  if (mood === 'storm' && !calmMotion.matches) {
    g.fillStyle = 'rgba(206, 228, 246, .42)';
    for (let n = 0; n < 90; n++) { const y = wrapAt(luckAt(n, 1, 71) * 900 + now * (.3 + luckAt(n, 3, 71) * .15), TOWN_H + 20) - 10, x = wrapAt(luckAt(n, 2, 71) * 2000 + y * .3, TOWN_W); g.fillRect(Math.round(x), Math.round(y), 1, 6); }
  }
  if (since < FIREWORK_MS && !calmMotion.matches) for (let n = 0; n < 6; n++) {
    const t = (since - n * 520) / 1500;
    if (t < 0 || t > 1) continue;
    const x = 70 + luckAt(n, Math.floor(townBuiltAt), 5) * 200, top = 14 + luckAt(n, 4, 5) * 22, color = ['#ffd84a', '#ff7a8c', '#7fe6ff', '#8cf0a0', '#e0a0ff', '#ffffff'][n];
    g.fillStyle = color;
    if (t < .35) { g.fillRect(Math.round(x), Math.round(96 - (96 - top) * t / .35), 1, 4); continue; }
    const age = (t - .35) / .65;
    g.globalAlpha = 1 - age;
    for (let ray = 0; ray < 18; ray++) for (const far of [.55, 1]) { const a = ray * Math.PI / 9, r = (1 - (1 - age) ** 3) * 24 * far; g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(top + Math.sin(a) * r + age * age * 12), 2, 2); }
    g.globalAlpha = 1;
  }
}
shipArts.merchants = shipArts.player.map((_, level) => ({ side: drawShipSide({ sail: ['#fff3d0', '#f0cf8a', '#c99a52'], flag: '#3f8f5a', trim: '#7b4a24', emblem: ['.###.', '#####', '#####', '.###.'], mark: '#c97a2a' }, level) }));
// Doppelt so groß auf die Leinwand c, damit darüber Leute mit erkennbaren Gesichtern Platz haben (js/ashore.js)
const townCanvas = makeCanvas(TOWN_W, TOWN_H);
function paintTownScene(c, look, now, mood, options) {
  const g = c.getContext('2d');
  paintTown(townCanvas.getContext('2d'), look, now, mood, options);
  g.imageSmoothingEnabled = false;
  g.drawImage(townCanvas, 0, 0, c.width, c.height);
  emit('townFolk', g, look, now, mood, options);
}
// Ein stehendes Bild, für das Crew-Fenster und den Abschied
function townPicture(home, island) {
  const c = makeCanvas(TOWN_W * 2, TOWN_H * 2);
  c.className = 'townPicture';
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', `Picture of ${home.name}`);
  paintTownScene(c, townOf(home, island), 400, island ? skyMood() : 'dusk', { attacked: island?.enemy ? isMarine(island) ? 'marines' : 'pirates' : null });
  return c;
}

// ---------- Eigenes Fenster ----------
// Kein ask(), denn eine offene Rückfrage hält die Spielzeit an
const homePanel = element('section', 'box panel'), homeContent = element('div'), homePicture = makeCanvas(TOWN_W * 2, TOWN_H * 2);
homePanel.id = 'homePanel';
homePanel.hidden = true;
homePicture.className = 'townPicture';
{
  const close = button('X', true, hideHome);
  close.className = 'close';
  close.setAttribute('aria-label', 'Close');
  homePanel.append(close, homeContent);
  $('crewPanel').after(homePanel);
}
let homeView = 'town';               // Schlüssel aus HOME_VIEWS
const HOME_VIEWS = {                 // show: steht er zur Auswahl? label und picture für den Knopf, content baut den Inhalt
  town: { show: () => true, label: () => 'Town', picture: 'homeport', content: () => buildingsView(homeIsland()) },
  tavern: { show: () => townLevel('tavern') > 0, label: () => `Tavern (${game.home.guests.length})`, picture: 'tavern', content: () => tavernView() },
  market: { show: () => townLevel('market') > 0, label: () => `Black Market (${game.home.offers.length})`, picture: 'market', content: () => marketView() },
};
let homeClocks = [], homeShown = '', newGuests = false;
function openHome(view = 'town') {
  homeView = view;
  hideCrew();
  hidePlace();
  hideDivisions();
  homePanel.hidden = false;
  showHome();
  homePanel.scrollTop = 0;
}
function hideHome() { homePanel.hidden = true; }
// Alles, was die Knöpfe verändert: nur dann wird das Fenster neu gebaut, sonst ginge beim Klicken etwas verloren
function homeState() {
  const { home, berry } = game;
  if (!home) return JSON.stringify([myTerritories().map(i => [i.name, !!i.enemy]), game.homePack, tuned('homeState', [])]);
  return JSON.stringify([home, homeIsOpen(), atHome(), crewIsFull(), Object.keys(TOWN).map(type => [canBuildTown(type), goodsStock(TOWN[type].good)]), forgedAtk(), guardAtk(),
    hasStatueSite(), canBuildStatue(), home.guests.map(guest => berry >= guestPrice(guest)), home.offers.map(offer => berry >= offerPrice(offer)), tuned('homeState', [])], (key, value) => key === 'guestIn' || key === 'offersIn' ? undefined : value);
}
function refreshHome() { updateHomeButton(); if (!homePanel.hidden && homeState() !== homeShown) showHome(); }
function showHome() { keepFocus(homePanel, drawHome); }
function drawHome() {
  homeClocks = [];
  const { home } = game;
  if (home) checkOffers();
  if (!home || !HOME_VIEWS[homeView].show()) homeView = 'town';
  if (homeView === 'tavern') newGuests = false;
  homeContent.replaceChildren(homeLine('label', () => `Home port · You have ${formatBerry(game.berry)}`), ...(home ? townView() : foundingView()));
  homeShown = homeState();
  paintHome(performance.now());
  updateHomeButton();
}
let homePaintedAt = 0;
function paintHome(now) {
  const island = homeIsland();
  if (!island) return;
  homePaintedAt = now;
  paintTownScene(homePicture, townOf(game.home, island), calmMotion.matches ? 400 : now, skyMood(), { attacked: island.enemy ? isMarine(island) ? 'marines' : 'pirates' : null, ship: atHome() ? game.shipLevel : null, since: now - townBuiltAt });
}
on('drawMini', (_, now) => { if (!homePanel.hidden && now - homePaintedAt > (calmMotion.matches ? 2000 : 80)) paintHome(now); });

const homeLine = (className, text) => { const line = element('p', className, text()); homeClocks.push(() => { const now = text(); if (line.textContent !== now) line.textContent = now; }); return line; };
const plainGoods = n => String(Math.round(n * 10) / 10);
const showOnMap = island => {
  const [x, y] = islandCenter(island);
  hideHome();
  releaseKeys();
  setLook((x + .5) * TILE - canvas.width / 2, (y + .5) * TILE - canvas.height / 2);
  document.body.classList.add('looking');
  $('mapBar').hidden = false;
  showPlace(island);
};
// Nächste Insel mit dieser Ware, die einem noch nicht gehört
function nearestWith(good) {
  const from = homeIsland();
  return game.islands.filter(i => !i.own && inMySea(i) && i.kind !== 'deep' && emperorAt(i) < 0 && landGoods(i).includes(good)).sort((a, b) => seatDistance(a, from) - seatDistance(b, from))[0];
}
function townView() {
  const { home } = game, island = homeIsland(), title = element('h2', '', home.name), rename = button('Rename', true, askForHomeName), tabs = element('div', 'homeTabs');
  rename.className = 'demote';
  title.append(rename);
  const views = Object.keys(HOME_VIEWS).filter(view => HOME_VIEWS[view].show());
  tabs.append(...views.map(view => {
    const b = button(HOME_VIEWS[view].label(), true, () => { homeView = view; showHome(); });
    b.prepend(icon(HOME_VIEWS[view].picture));
    b.setAttribute('aria-pressed', view === homeView);
    if (view === homeView) b.className = 'chosen';
    return b;
  }));
  return [title, homePicture,
    ...(island.enemy ? [element('p', 'warning', `The ${island.enemy.name} are attacking! All business stops until they are beaten.${guardAtk() ? ' Your Division is on its way.' : ' Sail home and fight, or found a Division to guard your islands.'} Your buildings and everybody who lives here are safe.`)] : []),
    ...(views.length > 1 ? [tabs] : []), ...HOME_VIEWS[homeView].content()];
}
function buildingsView(island) {
  const size = townSize(game.home), grid = element('div', 'buildings'), plots = townPlots(island), show = button('Show on map', true, () => showOnMap(island)), foot = element('div', 'deal');
  grid.append(...Object.keys(TOWN).map(buildingCard));
  foot.append(show, ...tuned('townButtons', []));
  if (hasStatueSite()) grid.append(statueCard());
  return [grid, element('p', '', `On ${island.name}. Building plots in use: ${plotsUsed()} of ${plots}.${size ? ` Attackers are ${townDanger(island) > 1 ? `${plainGoods(townDanger(island))} times as strong` : 'no stronger'} here${townDanger(island) > 1 ? '' : ' than elsewhere'}: ${guardAtk() >= safeTotal() ? 'your guard keeps them away.' : guardAtk() ? 'your guard needs more ATK to keep them away.' : 'you need a Division on guard.'}` : ' A big town attracts attackers.'}`), foot];
}
function buildingCard(type) {
  const { name, good, effect } = TOWN[type], level = townLevel(type), card = element('div', level ? 'building' : 'building empty'), head = element('div', 'personHead'), deal = element('div', 'deal'), { home } = game;
  const stars = element('span', 'levels', '●'.repeat(level) + '○'.repeat(TOWN_LEVELS - level));
  stars.setAttribute('aria-label', `Level ${level} of ${TOWN_LEVELS}`);
  head.append(icon(type), element('b', 'personName', name), stars);
  card.append(head, element('p', '', level ? effect(level) + (type === 'forge' && forgedAtk() ? ` Now: +${forgedAtk().toLocaleString('en-US')} ATK.` : '') : effect(1)));
  card.append(...tuned('buildingLines', [], type));
  if (home.carried === type) card.append(element('p', 'label', 'Brought along: needs no plot and no goods.'));
  if (level === TOWN_LEVELS) { card.append(element('p', 'win', 'Highest level')); return card; }
  const goods = nextGoods(type), stock = goodsStock(good);
  if (level) card.append(element('p', 'label', `Next: ${effect(level + 1)}`));
  if (!hasPlot(type)) { card.append(element('p', 'warning', 'No free building plot on this island.')); return card; }
  if (goods) {
    const line = element('p', stock >= goods ? 'goods' : 'goods warning', `${GOODS[good]}: ${plainGoods(stock)} of ${goods} `);
    line.prepend(icon(good));
    const near = stock < goods && nearestWith(good);
    line.title = `${GOODS[good]} comes from ${GOOD_LANDS[goodsKind(homeIsland())][good].map(landName).join(', ')} islands`;
    if (near) { const b = button(near.name, true, () => showOnMap(near)); b.className = 'mapLink'; b.title = `Show ${near.name} on the map`; line.append('Try ', b); }
    card.append(line);
  }
  card.append(...tuned('buildingNeeds', [], level + 1));
  deal.append(button(`${level ? `Level ${level + 1}` : 'Build'}: ${formatBerry(nextPrice(type))}`, canBuildTown(type), () => buildTown(type)));
  card.append(deal);
  return card;
}
function statueCard() {
  const level = statueLevel(), card = element('div', `building statue${level ? '' : ' empty'}`), head = element('div', 'personHead'), price = STATUE_PRICES[level], metal = STATUE_METALS[level];
  head.append(icon('statue'), element('b', 'personName', level ? `${STATUE_METALS[level - 1]} statue` : 'Statue'));
  card.append(head);
  if (price) head.append(button(`${level ? metal : 'Build'}: ${formatBerry(price)}`, canBuildStatue(), buildStatue));
  card.append(element('p', '', level ? `${game.crew.members[0].name} greets every ship that sails in.${price ? '' : ' The whole sea has seen it by now.'}` : `A statue of ${game.crew.members[0].name} in the harbor. It does nothing at all, but everyone will see it.`));
  return card;
}
const sailHomeHint = what => atHome() || !homeIsOpen() ? [] : [element('p', 'label', `Sail to ${homeIsland().name} to ${what}.`)];
function tavernView() {
  const { guests } = game.home, ready = homeIsOpen() && atHome();
  return [
    homeLine('label', () => homeIsOpen() ? `Next guest: ${clockText(game.home.guestIn)}. Up to ${GUESTS_MAX} wait for you, then the first one leaves.` : 'Nobody comes in while the town is under attack.'),
    ...sailHomeHint('hire them'), ...(crewIsFull() ? [element('p', 'warning', 'Your ship is full. New people can still wait here or join a Division, if there is room.')] : []),
    ...(guests.length ? [...guests].reverse().map(guest => {
      const row = element('div', 'person'), head = element('div', 'personHead'), deal = element('div', 'deal'), price = guestPrice(guest);
      head.append(posterButton(guest), personName(guest), personAtk(guest));
      deal.append(button(`Hire: ${formatBerry(price)}`, ready && !crewIsFull() && game.berry >= price, () => hireGuest(guest)), ...(crewIsFull() ? recruitChoices(guest) : []).map(choice => button(choice.division ? `Hire for ${divisionName(choice.division)}` : 'Hire to wait here', ready && game.berry >= price, () => hireGuest(guest, choice))));
      row.append(tagsBelow(head), deal);
      return row;
    }) : [element('p', '', 'The tables are empty right now.')]),
  ];
}
function marketView() {
  const { offers } = game.home, ready = homeIsOpen() && atHome() && !bagIsFull();
  return tuned('marketView', [
    ...(bagIsFull() ? [element('p', 'warning', `Your inventory is full (${bagText()}). Make room before you buy something.`)] : []),
    homeLine('label', () => homeIsOpen() ? `New offers: ${clockText(game.home.offersIn)}` : 'The dealers hide while the town is under attack.'), ...sailHomeHint('buy something'),
    ...(offers.length ? offers.flatMap(offer => {
      const { item } = offer, price = offerPrice(offer), { weapon, fruit } = item, buy = () => buyOffer(offer);
      if (weapon) return shopOffer(weaponTag(weapon), `+${weapon.atk} ATK`, 'A rare weapon with a name of its own.', price, ready, buy);
      const name = element('span', 'personName', fruitTitle(item));
      name.prepend(fruitIcon(fruit, 24, item.power), ' ');
      return shopOffer(name, `+${FRUITS[fruit].atk} ATK`, item.power && typeof powerText === 'function' ? powerText(item) : 'The dealer knows exactly what it is.', price, ready, buy);
    }) : [element('p', '', 'Sold out. Wait for new offers.')]),
  ], ready);
}

// ---------- Gründen und benennen ----------
const homeSpots = () => myTerritories().filter(i => !i.enemy).sort((a, b) => townPlots(b) - townPlots(a) || b.own.rate - a.own.rate);
function foundingView() {
  const spots = homeSpots(), list = element('div', 'targets'), pack = game.homePack;
  list.append(...spots.map(island => {
    const row = element('div', 'target'), text = element('div', 'personName', island.name);
    text.append(element('div', 'label', `${landName(islandLandscape(island))}, ${townPlots(island)} building plots, ${goodsText(island)}`));
    row.append(text, button('Choose', true, () => askToFound(island)));
    return row;
  }));
  return [element('h2', '', 'Found your home port'),
    element('p', '', 'One of your islands becomes your home and grows into a harbor town, building by building. Bigger islands have room for more buildings. You can only choose once in each sea.'),
    ...(pack ? [element('p', 'fresh', `Your ${TOWN[pack.type].name} (level ${pack.level}) is waiting on board and needs no plot.`)] : []),
    ...tuned('foundingNotes', []),
    ...(spots.length ? [list] : [element('p', 'warning', 'You own no island here yet. Raise your flag on one first.')])];
}
const cutName = text => text.trim().slice(0, HOME_NAME).trim();
function nameInput(value) {
  const input = element('input');
  input.maxLength = HOME_NAME;
  input.value = value;
  input.setAttribute('aria-label', 'Name of your home port');
  input.className = 'homeName';
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('dialogButtons').firstChild.click(); } };
  return input;
}
function askToFound(island) {
  const { homeHint, crew } = game, hint = cutName(homeHint ? homeHint.startsWith('New ') ? homeHint : `New ${homeHint}` : `Port ${crew.members[0].name.split(' ')[0]}`), input = nameInput(hint), box = element('div', 'farewell');
  releaseKeys();
  box.append(townPicture({ name: hint, island: island.name, buildings: game.homePack ? { [game.homePack.type]: game.homePack.level } : {} }, island), input);
  ask({
    title: `Make ${island.name} your home?`,
    text: `It has room for ${townPlots(island)} buildings and delivers ${goodsText(island)}. What is your town called?`,
    content: box,
    buttons: [{ label: 'Found it', action: () => foundHome(island, cutName(input.value) || hint) }, { label: 'Not here' }],
  });
  input.select();
  input.focus();
}
function askForHomeName() {
  const { home } = game, input = nameInput(home.name), box = element('div', 'farewell');
  releaseKeys();
  box.append(input);
  ask({ title: 'Rename your home port', content: box, buttons: [{ label: 'Rename', action: () => { home.name = cutName(input.value) || home.name; afterDeal(); } }, { label: 'Cancel' }] });
  input.select();
  input.focus();
}

// ---------- Einstiege: Knopf oben, Inselfenster, Crew-Fenster ----------
const homeButton = button('Home', true, () => { if (homePanel.hidden) openHome(); else hideHome(); homeButton.blur(); });
homeButton.id = 'toHome';
$('toCrew').after(homeButton);
function updateHomeButton() {
  const { home, homePack } = game, text = home && !homeIsOpen() ? 'Home (attack)' : home && newGuests ? 'Home (new)' : 'Home';
  homeButton.hidden = !home && !homePack && !myTerritories().length && !tuned('homeWaiting', false) || !shows('home');
  homeButton.title = home ? `${home.name}, your home port` : 'Found your home port';
  if (homeButton.textContent !== text) homeButton.textContent = text;
}
on('hud', refreshHome);
on('deal', refreshHome);
on('start', () => { hideHome(); homeView = 'town'; newGuests = false; townBuiltAt = -1e9; packChoice = null; });
on('step', hideHome);
on('dock', island => { if (isHome(island)) hideHome(); });
// Andere Fenster und das Hafenfenster liegen übereinander, deshalb ist immer nur eins offen
on('crewWindow', hideHome);
on('place', place => {
  if (!homePanel.hidden) hideHome();
  if (place.crew || !place.own && !game.home || !shows('home')) return;
  const parts = [], goods = goodsText(place), deal = element('div', 'deal homeDeal');
  if (isHome(place)) {
    $('placeLabel').textContent = place.enemy ? 'Your home port, under attack' : 'Your home port';
    $('placeName').textContent = game.home.name;
    deal.append(button(`Open ${game.home.name}`, true, () => openHome()));
    parts.push(element('p', 'label', `On ${place.name}.${place.enemy ? '' : ` Delivers ${goods}.`}`), deal);
  } else {
    if (place.kind !== 'deep') parts.push(element('p', 'label', `${place.own && !place.enemy ? 'Delivers' : 'Goods:'} ${goods}${place.own && wasPeaceful(place) ? ' (half, because you did not have to fight for it)' : ''}`));
    if (!game.home && !place.enemy) { deal.append(button('Found your home port here', true, () => askToFound(place))); parts.push(deal); }
  }
  const info = $('placeInfo');
  if (place.enemy) info.firstChild.after(...parts); else info.prepend(...parts);
});

const homeBox = element('details'), homeBoxTitle = element('summary'), homeBoxContent = element('div');
homeBox.id = 'homeBox';
homeBox.append(homeBoxTitle, homeBoxContent);
$('territories').closest('details').after(homeBox);
homeBox.ontoggle = fillHomeBox;      // Bilder erst malen, wenn man sie sieht
on('crewWindow', fillHomeBox);
function fillHomeBox() {
  if (!game) return;
  homeBox.hidden = !shows('home');
  const { home, oldHomes } = game, deal = element('div', 'deal'), parts = [], island = homeIsland();
  homeBoxTitle.textContent = `Home port${home ? `: ${home.name}` : ''}`;
  if (!homeBox.open) return homeBoxContent.replaceChildren();
  deal.append(button(home ? 'Visit' : 'Found your home port', !!home || myTerritories().length > 0, () => openHome()));
  if (home) parts.push(townPicture(home, island));
  else parts.push(element('p', '', `None yet in this sea.${game.homePack ? ` Your ${TOWN[game.homePack.type].name} (level ${game.homePack.level}) is waiting on board.` : ''}${myTerritories().length ? '' : ' Raise your flag on an island first.'}`));
  parts.push(deal);
  if (oldHomes.length) parts.push(element('p', 'label', 'Towns you left behind:'), ...oldHomes.flatMap(town => {
    const names = Object.keys(town.buildings).map(type => `${TOWN[type].name} ${town.buildings[type]}`).join(', ');
    return [townPicture(town), element('p', '', `${town.name}, ${town.sea}${names ? `: ${names}` : ''}`)];
  }));
  homeBoxContent.replaceChildren(...parts);
}
