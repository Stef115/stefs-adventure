// ---------- Sichtungen: Dinge, die auf dem Meer treiben und zu denen man hinfahren kann ----------
// game.sightings = [{ kind, x, y, left }], left ist die Spielzeit in ms, bis sie verschwinden.
// game.sightingIn: Zeit bis zur nächsten. game.maps = [{ x, y, sea, from }] sind Schatzkarten.
const SIGHTING_MS = [22e3, 45e3];    // so oft taucht etwas auf
const SIGHTING_LIFE = 80e3;
const SIGHTINGS_MAX = 3, MAPS_MAX = 5;
const SEA_LOOT = {                   // Berry [von, bis] je Gebiet
  ocean: { crate: [2e5, 9e5], treasure: [3e6, 9e6], wreck: 3e5, box: 1e6 },
  grand: { crate: [1e6, 5e6], treasure: [15e6, 45e6], wreck: 15e5, box: 4e6 },
  newWorld: { crate: [4e6, 18e6], treasure: [60e6, 150e6], wreck: 6e6, box: 15e6 },
};
const roundBerry = n => Math.round(n / 1000) * 1000;
const lootIn = ([min, max]) => roundBerry(min + (max - min) * Math.random() ** 1.5);
const hereArea = () => currentRegion()?.area || (tileAt(game.ship) === GRAND ? (seaAt(game.ship.x) === 0 ? 'grand' : 'newWorld') : 'ocean');

// weight: wie oft, open: beim Drüberfahren
const SIGHTINGS = {
  crate: { name: 'a floating crate', weight: 30, open: openCrate },
  bottle: { name: 'a message in a bottle', weight: 20, open: openBottle },
  wreck: { name: 'a drifting wreck', weight: 14, open: openWreck },
  castaway: { name: 'somebody on a raft', weight: 12, open: openCastaway },
  merchant: { name: 'a merchant boat', weight: 13, open: openMerchant },
  seaKing: { name: 'a huge shadow in the water', weight: 10, open: openSeaKing },
  ghost: { name: 'a ghost ship', weight: 5, open: openGhost },
  whirlpool: { name: 'a whirlpool', weight: 5, open: openWhirlpool, areas: ['ocean', 'newWorld'] },
};

on('game', g => {
  g.sightings ||= [];
  g.maps ||= [];
  g.sightingIn ??= 12e3;
});
saveChecks.push((g, { num, list, text, on: inside }) => num(Math.max(0, g.sightingIn)) && list(g.sightings) && g.sightings.every(s => Object.hasOwn(SIGHTINGS, s.kind) && inside(s) && Number.isFinite(s.left))
  && list(g.maps) && g.maps.every(m => inside(m) && text(m.sea) && g.islands.some(i => i.name === m.from)));

on('tick', passed => {
  for (const s of game.sightings) s.left -= passed;
  game.sightings = game.sightings.filter(s => s.left > 0 && inMySea(s));
  game.sightingIn -= passed * tuned('sightingSpeed', 1);
  if (game.sightingIn > 0) return;
  game.sightingIn = randInt(...SIGHTING_MS);
  spawnSighting();
});
function spawnSighting(kind) {
  const region = currentRegion();
  if (!region || game.sightings.length >= SIGHTINGS_MAX || autopilot.length) return null;
  const kinds = Object.keys(SIGHTINGS).filter(k => !SIGHTINGS[k].areas || SIGHTINGS[k].areas.includes(region.area));
  const weights = tuned('sightingWeights', Object.fromEntries(kinds.map(k => [k, SIGHTINGS[k].weight])));
  let roll = Math.random() * kinds.reduce((sum, k) => sum + weights[k], 0);
  kind ||= kinds.find(k => (roll -= weights[k]) < 0) || kinds[0];
  const { blocked } = shipBlocker(game.islands, game.ships, game.ship), { x: px, y: py } = game.ship, up = region.area === 'ocean' ? 6 : 4;
  for (let tries = 0; tries < 200; tries++) {
    const x = px + randInt(-10, 10), y = py + randInt(-up, up);
    if (Math.abs(x - px) < 4 && Math.abs(y - py) < 3 || !inMap(x, y) || blocked.has(key(x, y)) || world[key(x, y)] !== region.water || !inMySea({ x, y })) continue;
    if (game.sightings.some(s => Math.abs(s.x - x) < 3 && Math.abs(s.y - y) < 3)) continue;
    const sighting = { kind, x, y, left: SIGHTING_LIFE };
    game.sightings.push(sighting);
    unsaved = true;
    playSound('spot');
    const side = Math.abs(x - px) > Math.abs(y - py) ? (x > px ? 'to the east' : 'to the west') : y > py ? 'to the south' : 'to the north';
    showToast(`Your lookout spots ${SIGHTINGS[kind].name} ${side}!`, 4500);
    return sighting;
  }
  return null;
}
// Auch nachträglich, wenn beim Ankommen gerade ein anderes Fenster aufging
function checkWater() {
  if ($('dialog').open || !game.sightings.length && !game.maps.length) return;
  const tiles = shipTiles(game.ship.x, game.ship.y), under = p => tiles.some(([x, y]) => x === p.x && y === p.y);
  const found = game.sightings.find(under);
  if (found) {
    game.sightings = game.sightings.filter(s => s !== found);
    unsaved = true;
    releaseKeys();
    SIGHTINGS[found.kind].open(found);
    emit('sighting', found.kind);
    return;
  }
  const map = game.maps.find(m => under(m) && inMySea(m));
  if (map) digTreasure(map);
}
on('step', checkWater);
on('idle', checkWater);

const gainBerry = amount => { game.berry += amount; playSound('coin'); };

// ---------- Kiste und Flaschenpost ----------
function openCrate() {
  const area = hereArea(), roll = Math.random();
  if (roll < .14 && game.potions < POTIONS_MAX) {
    game.potions++;
    playSound('coin');
    showToast('The crate holds a potion for your Doctor!');
  } else if (roll < .3) {
    const { weapon } = randomWeapon(area);
    game.inventory.push({ weapon });
    playSound('magic');
    showToast(`The crate holds a weapon: ${weapon.name} (+${weapon.atk} ATK)!`);
  } else {
    const amount = lootIn(SEA_LOOT[area].crate);
    gainBerry(amount);
    showToast(`The crate holds ${formatBerry(amount)}!`);
  }
  afterDeal();
}
const LETTERS = [
  'Dear Mum, the captain says the island is just behind the next wave. He has been saying that for three weeks.',
  'Whoever finds this: never play cards with a skeleton. He has nothing to lose.',
  'If you are reading this, the bottle worked. Please send cheese.',
  'I hid my treasure so well that I cannot find it anymore. Good luck to you.',
  'The Tidebreaker always wants to board. Stand behind your cannons and let him come!',
  'They say the thousand lanterns blind every lookout. Trust your gut out there.',
  'Rule one: cannons beat boarding. Rule two: boarding beats cover. Rule three: I forgot rule three.',
  'To my dearest enemy: your hat is ugly. Yours truly.',
  'Day 40: we ate the map. It tasted of coconut.',
  'The Pale Queen grows stronger with every clash she wins. Do not let her win any.',
  'My parrot has learned to say "attack". We are now at war with two islands.',
  'Clean boots on a castaway? Then the raft is a trick, my friend.',
  'The fire of the Ashen King grows hotter every round. Hit him hard and hit him early.',
  'Lost: one wooden leg. Found: one very happy dog.',
];
function openBottle() {
  if (game.maps.length < MAPS_MAX && Math.random() < .7) {
    const map = makeMap();
    if (map) { game.maps.push(map); afterDeal(); playSound('magic'); return showMap(map, true); }
  }
  playSound('click');
  ask({ title: 'A message in a bottle', content: element('p', 'letter', pick(LETTERS)), buttons: [{ label: 'Throw it back' }] });
}

// ---------- Schatzkarten: das Kreuz liegt im Wasser, in der Nähe einer Insel ----------
function makeMap() {
  const region = currentRegion();
  if (!region) return null;
  const islands = game.islands.filter(i => inMySea(i) && !i.kind && !isOffRoute(i)
    && Math.hypot(i.x - game.ship.x, i.y - game.ship.y) > 6 && (region.area !== 'grand' || i.x > game.ship.x));
  const { blocked } = shipBlocker(game.islands, game.ships, game.ship);
  for (let tries = 0; islands.length && tries < 300; tries++) {
    const island = pick(islands), x = island.x + randInt(-7, 7), y = island.y + randInt(-5, 5);
    if (!inMap(x, y) || blocked.has(key(x, y)) || world[key(x, y)] !== region.water || !inMySea({ x, y }) || game.maps.some(m => m.x === x && m.y === y)) continue;
    // Nur wo auch das größte Schiff hinkommt
    if (!shipTiles(x, y, SHIPS[2]).every(([a, b]) => inMap(a, b) && world[key(a, b)] === region.water)) continue;
    return { x, y, sea: regionName(x, y), from: island.name };
  }
  return null;
}
function mapClue({ x, y, from }) {
  const island = game.islands.find(i => i.name === from), dx = x - island.x, dy = y - island.y;
  const parts = [dx && `${Math.abs(dx)} ${Math.abs(dx) === 1 ? 'tile' : 'tiles'} ${dx > 0 ? 'east' : 'west'}`, dy && `${Math.abs(dy)} ${Math.abs(dy) === 1 ? 'tile' : 'tiles'} ${dy > 0 ? 'south' : 'north'}`].filter(Boolean);
  return `The X lies ${parts.join(' and ')} of ${from} (X ${island.x}, Y ${island.y}).`;
}
function mapPicture(map) {
  const W = 25, H = 15, size = 14, c = makeCanvas(W * size, H * size), g = c.getContext('2d'), island = game.islands.find(i => i.name === map.from);
  c.className = 'treasureMap';
  c.setAttribute('aria-hidden', 'true');
  const x0 = Math.round((map.x + island.x) / 2) - (W >> 1), y0 = Math.round((map.y + island.y) / 2) - (H >> 1), random = seeded(map.x * 991 + map.y);
  g.fillStyle = '#ecd9a5'; g.fillRect(0, 0, c.width, c.height);
  for (let n = 0; n < 260; n++) { g.fillStyle = `rgba(150, 105, 45, ${(random() * .16).toFixed(2)})`; g.fillRect(random() * c.width, random() * c.height, 3 + random() * 14, 2 + random() * 5); }
  g.strokeStyle = 'rgba(120, 80, 40, .22)';
  for (let n = 1; n < W; n++) { g.beginPath(); g.moveTo(n * size + .5, 0); g.lineTo(n * size + .5, c.height); g.stroke(); }
  for (let n = 1; n < H; n++) { g.beginPath(); g.moveTo(0, n * size + .5); g.lineTo(c.width, n * size + .5); g.stroke(); }
  for (const i of game.islands) for (const [x, y] of islandTiles(i)) {
    if (x < x0 || y < y0 || x >= x0 + W || y >= y0 + H) continue;
    g.fillStyle = '#6b4420'; g.fillRect((x - x0) * size, (y - y0) * size, size, size);
    g.fillStyle = i === island ? '#b9803c' : '#c9a468'; g.fillRect((x - x0) * size + 2, (y - y0) * size + 2, size - 4, size - 4);
  }
  g.fillStyle = '#4a2c14'; g.font = 'bold 13px Georgia, serif'; g.textAlign = 'center';
  g.fillText(island.name, Math.max(60, Math.min(c.width - 60, (island.x - x0 + .5) * size)), (island.y - y0) * size + (island.y - y0 > 2 ? -5 : size * 2.4));
  g.strokeStyle = '#b3201a'; g.lineWidth = 4;
  const cx = (map.x - x0 + .5) * size, cy = (map.y - y0 + .5) * size;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx - 6, cy - 6 * s); g.lineTo(cx + 6, cy + 6 * s); g.stroke(); }
  return c;
}
function showMap(map, fresh = false) {
  releaseKeys();
  const box = element('div', 'mapBox');
  box.append(mapPicture(map), element('p', '', mapClue(map)));
  ask({ title: fresh ? 'You found a treasure map!' : 'Treasure map', text: fresh ? 'Sail exactly onto the X to dive for the treasure. You find your maps in the crew window.' : '', content: box, buttons: [{ label: 'Close the map' }] });
}
function digTreasure(map) {
  const area = hereArea(), amount = lootIn(SEA_LOOT[area].treasure), extras = [];
  game.maps = game.maps.filter(m => m !== map);
  game.berry += amount;
  if (Math.random() < .35) {
    const { weapon } = randomWeapon(area), rare = weapon.rare ? weapon : { name: pick(RARE_WEAPON_NAMES), atk: weapon.atk * RARE_WEAPON_ATK, rare: true };
    game.inventory.push({ weapon: rare });
    extras.push(`the legendary weapon ${rare.name} (+${rare.atk} ATK)`);
  }
  if (Math.random() < .18) { game.inventory.push({ fruit: randomFruit() }); extras.push('an unknown Devil Fruit'); }
  releaseKeys();
  playSound('chest');
  emit('treasure', map, extras);     // extras: was sonst noch in der Truhe liegt, darf ergänzt werden
  afterDeal();
  const chest = copyCanvas(seaArt.chest, 'seaPicture');
  ask({ title: 'X marks the spot!', text: `Your crew dives down and brings up an old chest. It holds ${formatBerry(amount)}${extras.length ? ` and ${extras.join(' and ')}` : ''}!`, content: chest, buttons: [{ label: 'Take it all' }] });
}
// Karten gelten nur im selben Meer
on('idle', () => {
  if (!game.maps.length || !currentRegion()) return;
  const sea = regionName(game.ship.x, game.ship.y), old = game.maps.filter(m => m.sea !== sea);
  if (!old.length) return;
  game.maps = game.maps.filter(m => m.sea === sea);
  unsaved = true;
  showToast(`${old.length === 1 ? 'Your treasure map shows' : 'Your treasure maps show'} another sea. You throw ${old.length === 1 ? 'it' : 'them'} away.`);
});
on('crewWindow', () => {
  if (!game.maps.length) return;
  const list = game.maps.map(map => {
    const b = button('', true, () => showMap(map));
    b.className = 'item';
    b.append(copyCanvas(seaArt.map, 'fruitIcon'), element('span', '', `Treasure map: near ${map.from}`));
    return b;
  });
  if (!game.inventory.length && !game.potions && !game.newWorldSeen && !redsRead()) $('inventory').replaceChildren();
  $('inventory').append(...list);
});

// ---------- Wrack: immer tiefer hinein, aber es kann jederzeit einstürzen ----------
const WRECK_ROOMS = ['the deck', 'the galley', 'the cargo hold', 'the armory', 'the captain\'s cabin'];
const WRECK_RISK = [0, .12, .22, .32, .42];
function openWreck() {
  const area = hereArea(), base = SEA_LOOT[area].wreck, careful = hasRole('shipwright') ? .06 : 0;
  let room = 0, berry = 0, items = [];
  const loot = () => {
    berry += roundBerry(base * (1 + room * 1.1) * (.7 + Math.random() * .6));
    if (room === 3) items.push({ weapon: randomWeapon(area).weapon });
    if (room === 4) items.push(Math.random() < .3 ? { fruit: randomFruit() } : { weapon: { name: pick(RARE_WEAPON_NAMES), atk: randInt(...WEAPONS[area].atk) * RARE_WEAPON_ATK, rare: true } });
  };
  const haul = () => [berry && formatBerry(berry), ...items.map(i => i.weapon ? `${i.weapon.name} (+${i.weapon.atk} ATK)` : 'an unknown Devil Fruit')].filter(Boolean).join(', ');
  const leave = () => {
    game.berry += berry;
    game.inventory.push(...items);
    playSound('coin');
    showToast(`You leave the wreck with ${haul()}.`, 5000);
    if (room === 4) emit('wreckCleared');
    afterDeal();
  };
  const show = () => {
    const risk = room < 4 ? Math.max(0, WRECK_RISK[room + 1] - careful) : 0;
    ask({
      title: 'A drifting wreck',
      text: `You search ${WRECK_ROOMS[room]}. So far you found: ${haul()}. ${room < 4
        ? `Next is ${WRECK_ROOMS[room + 1]}. The wood creaks: there is a ${Math.round(risk * 100)}% chance that the wreck breaks apart and you lose everything you found.${careful ? ' Your Shipwright shows you where to step.' : ''}`
        : 'There is nothing deeper than this. What a haul!'}`,
      content: copyCanvas(seaArt.wreck, 'seaPicture'),
      buttons: [...(room < 4 ? [{ label: 'Go deeper', action: () => {
        if (Math.random() < risk) {
          playSound('wreckBreak');
          return ask({ title: 'The wreck breaks apart!', text: `Your crew barely makes it back to the ship. ${haul()} sinks to the bottom of the sea.`, buttons: [{ label: 'So close...' }] });
        }
        room++;
        loot();
        playSound('wreckStep');
        show();
      } }] : []), { label: 'Take it and leave', action: leave }],
      mustChoose: true,
    });
  };
  loot();
  playSound('wreck');
  show();
}

// ---------- Schiffbrüchige: meistens echt, manchmal eine Falle. Der Hinweis verrät es. ----------
const CASTAWAY_HONEST = ['They are sunburnt and can hardly speak.', 'They are hugging an empty water barrel.', 'Their clothes are torn to rags.', 'They cry with joy when they see your sails.', 'A tired seagull sits on their head.'];
const CASTAWAY_TRAP = ['Their boots are surprisingly clean.', 'They keep looking over their shoulder at the horizon.', 'The raft has a fresh coat of paint.', 'They ask how much Berry you carry.', 'They smell of roast meat and perfume.'];
function openCastaway() {
  const area = hereArea(), trap = Math.random() < .28, range = area === 'ocean' ? [8, 35] : area === 'grand' ? [35, 85] : [80, 170];
  const person = randomFighter(area, range);
  if (Math.random() < .3) person.role = pick(Object.keys(ROLES));
  const toll = roundBerry(game.berry * .12), look = pick(trap ? CASTAWAY_TRAP : CASTAWAY_HONEST), manager = crewManager(() => redrawDialog(show));
  const take = (label, how, add) => ({ label, action: () => {
    if (trap) {
      game.berry -= toll;
      playSound('lose');
      afterDeal();
      return ask({ title: 'It was a trick!', text: `At night, ${person.name} takes ${toll ? formatBerry(toll) : 'your last biscuits'} and disappears on the raft.`, buttons: [{ label: 'Lesson learned' }] });
    }
    add(person);
    playSound('win');
    showToast(`${person.name} joined your ${how}, for free!`);
    emit('rescued');
    afterDeal();
  } });
  function show() {
    const view = element('div'), row = element('ul', 'members');
    row.append(memberRow(person, false));
    view.append(row, tierGuide(), manager());
    ask({
      title: 'Somebody on a raft',
      text: `${person.name} waves at you from a tiny raft. ${look}`,
      content: view,
      buttons: [...(crewIsFull() ? [] : [take('Take them aboard', 'crew', addMember)]),
        ...enlistChoices(person).map(({ division, label, add }) => take(label, divisionName(division), add)),
        take(`Lower tier: +${lowerTierAtk(person)} ATK`, 'crew as a lower tier member', addDeckhand),
        { label: 'Sail on', action: () => {
          if (trap) { playSound('coin'); showToast('Good eye! Behind you, the "castaway" curses and rows away.'); }
        } }],
      mustChoose: true,
    });
  }
  show();
}

// ---------- Händlerboot: ein paar Angebote, die es im Shop so nicht gibt ----------
function openMerchant() {
  const area = hereArea(), box = SEA_LOOT[area].box, offer = randomWeapon(area), price = n => roundBerry(tuned('price', n));
  const goods = [
    { name: weaponTag(offer.weapon), atk: `+${offer.weapon.atk} ATK`, text: 'Cheaper than in any shop. Needs room in your inventory.', item: true, price: price(offer.price * .7), buy: () => game.inventory.push({ weapon: offer.weapon }) },
    { name: element('span', 'personName', 'Mystery box'), text: '"No refunds!" It may hold anything from old socks to a fortune.', price: price(box), buy: () => {
      const roll = Math.random();
      if (roll < .4) return `The box holds ${pick(['a pile of old socks', 'an angry crab', 'another, smaller box', 'a very detailed painting of the merchant'])}.`;
      if (roll < .8) { const win = roundBerry(box * (1.2 + Math.random())); game.berry += win; return `The box holds ${formatBerry(win)}!`; }
      if (roll < .94) { const { weapon } = randomWeapon(area); game.inventory.push({ weapon }); return `The box holds ${weapon.name} (+${weapon.atk} ATK)!`; }
      game.inventory.push({ fruit: randomFruit() });
      return 'The box holds an unknown Devil Fruit!';
    } },
  ];
  if (game.maps.length < MAPS_MAX) {
    const map = makeMap();
    if (map) goods.push({ name: element('span', 'personName', 'Treasure map'), text: '"Real! Mostly."', price: price(box * 1.5), buy: () => { game.maps.push(map); return `The X is near ${map.from}. Open the map in your crew window.`; } });
  }
  if (game.potions <= POTIONS_MAX - 2) goods.push({ name: element('span', 'personName', 'Two potions'), text: 'For your Doctor.', price: price(POTION_PRICE * 1.2), buy: () => { game.potions += 2; } });
  const list = element('div', 'merchant');
  const draw = () => list.replaceChildren(element('p', 'berry', `You have ${formatBerry(game.berry)}.`), ...goods.flatMap(good => good.sold
    ? [element('p', 'label', good.sold)]
    : shopOffer(good.name, good.atk, good.text, good.price, !(good.item && bagIsFull()), () => {
      if (game.berry < good.price) return;
      game.berry -= good.price;
      playSound('coin');
      good.sold = good.buy() || 'Sold. "A pleasure doing business!"';
      if (typeof good.sold !== 'string') good.sold = 'Sold. "A pleasure doing business!"';
      afterDeal();
      draw();
    })));
  draw();
  playSound('coin');
  ask({ title: 'A merchant boat', text: '"Ahoy! Best prices on all seas, and I am gone tomorrow!"', content: list, buttons: [{ label: 'Sail on' }] });
}

// ---------- Seekönig: ein starker Gegner, der die Crew trainiert. Er versenkt niemanden. ----------
const SEA_KINGS = ['Longneck Sea King', 'Horned Sea King', 'Striped Sea King', 'Old One-Eye', 'Moss-Backed Sea King'];
const SEA_KING_PLANS = {
  cannons: ['spit a wall of water', 'spat a wall of water', 'spitting'], board: ['ram your ship', 'rammed your ship', 'ramming'], cover: ['dive down and wait', 'dived down', 'diving'],
};
// Immer etwas schwächer als die Crew und nie stärker, als es zum Meer passt. Eine starke Crew gewinnt dort also sicher.
const SEA_KING_ATK = { ocean: 250, grand: 1500, newWorld: 12000 }, SEA_KING_SHARE = [.5, .95];
function openSeaKing({ x, y }) {
  const area = hereArea(), [low, high] = SEA_KING_SHARE;
  const atk = Math.round(Math.max(1, Math.min(SEA_KING_ATK[area], crewAtk() * (low + (high - low) * Math.random()))));
  const name = pick(SEA_KINGS), reward = lootIn(SEA_LOOT[area].crate) * 2, art = seaKingArt(name);
  const place = { x, y, level: 1, name, crew: [{ name, atk, role: null, haki: [], fruit: null }], berry: 0, art, plans: SEA_KING_PLANS, noRetreat: true, finish(won, view, share) {
    if (won) {
      const gained = train(wildlifeGain(atk) * 8 * share);
      gainBerry(reward);
      playSound('win');
      view.prepend(element('div', 'battleResult win', 'Win'));
      emit('seaKing');
      afterDeal();
      ask({ title: `You beat the ${name}!`, text: `Sea King meat for everybody, and you sell the rest for ${formatBerry(reward)}. ${gained ? `Your crew gained ${gained} ATK.` : 'Your crew learned a little.'}`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
    } else {
      const lost = roundBerry(berryLost(game.berry * .1));
      game.berry -= lost;
      playSound('lose');
      view.prepend(element('div', 'battleResult loss', 'Loss'));
      afterDeal();
      ask({ title: 'Swallowed and spat out', text: `The ${name} did not like the taste of your ship.${lost ? ` ${formatBerry(lost)} went overboard.` : ''}`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
    }
  } };
  playSound('seaKing');
  const meet = () => {
    const view = element('div', 'versus');
    view.append(monsterPicture(place), element('p', 'versusIntro', 'A Sea King blocks your way.'), versusSides(crewAtk(), atk, { name: 'Sea King' }), versusOdds(winChance(atk)),
      versusStakes({ berry: reward, texts: ['The best training for your crew.'] }, winChance(atk) === 1 ? SAFE_STAKE : tollStake(.1)));
    return view;
  };
  (reopenFight = () => ask({
    title: `The ${name} rises!`,
    content: meet(),
    buttons: [...fightButtons(place, 'Fight'), { label: 'Turn around slowly' }],
    mustChoose: true,
  }))();
}

// ---------- Geisterschiff: höher oder tiefer gegen einen toten Captain ----------
const CARD_NAMES = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const GHOST_FACTOR = 1.3, GHOST_ROUNDS = 5;
function openGhost() {
  const area = hereArea(), most = SEA_LOOT[area].box * 5, stakes = [.1, .25, .5].map(share => Math.min(most, roundBerry(game.berry * share))).filter((s, n, all) => s > 0 && all.indexOf(s) === n);
  playSound('ghost');
  ask({
    title: 'A ghost ship',
    text: '"Card game?" asks the bony captain. "Higher or lower. Every right guess raises the pot by 30%, a wrong one costs it all. Five in a row, and you get something from my own chest."',
    content: copyCanvas(seaArt.ghost, 'seaPicture'),
    buttons: [...stakes.map(stake => ({ label: `Bet ${formatBerry(stake)}`, action: () => { game.berry -= stake; afterDeal(); play(stake, randInt(1, 13), 0); } })), { label: 'Politely decline' }],
  });
  function play(pot, card, round) {
    const view = element('div', 'cards');
    view.append(element('div', 'card', CARD_NAMES[card]), element('p', '', round ? `Right! The pot holds ${formatBerry(pot)}.` : `The pot holds ${formatBerry(pot)}.`));
    const guess = higher => () => {
      const next = randInt(1, 13);
      if (next === card || next > card !== higher) {
        playSound('lose');
        return ask({ title: `${CARD_NAMES[next]}!`, text: next === card ? '"The same card! The house wins," laughs the ghost.' : '"Wrong! Dead men know their cards," laughs the ghost.', buttons: [{ label: 'Sail on' }] });
      }
      playSound('card');
      const more = roundBerry(pot * GHOST_FACTOR);
      if (round + 1 < GHOST_ROUNDS) return play(more, next, round + 1);
      const weapon = { name: 'Ghost Cutlass', atk: WEAPONS[area].atk[1] * RARE_WEAPON_ATK, rare: true };
      game.berry += more;
      game.inventory.push({ weapon });
      playSound('win');
      emit('ghostBeaten');
      afterDeal();
      ask({ title: 'Five in a row!', text: `The ghost stares at you. "Four hundred years, and nobody ever did that." You win ${formatBerry(more)} and the ${weapon.name} (+${weapon.atk} ATK).`, buttons: [{ label: 'Bow and leave' }] });
    };
    ask({
      title: 'Higher or lower?', content: view, mustChoose: true,
      buttons: [{ label: 'Higher', action: guess(true) }, { label: 'Lower', action: guess(false) }, ...(round ? [{ label: `Stop and take ${formatBerry(pot)}`, action: () => { gainBerry(pot); showToast(`You leave with ${formatBerry(pot)}.`); afterDeal(); } }] : [])],
    });
  }
}

// ---------- Strudel: spuckt einen irgendwo im selben Meer wieder aus ----------
function openWhirlpool() {
  const region = currentRegion(), { blocked } = shipBlocker(game.islands, game.ships, game.ship);
  for (let tries = 0; region && tries < 500; tries++) {
    const x = randInt(region.x0, region.x1), y = randInt(region.y0, region.y1);
    if (!shipTiles(x, y, SHIPS[2]).every(([a, b]) => inMap(a, b) && world[key(a, b)] === region.water && !blocked.has(key(a, b)))) continue;
    if (Math.hypot(x - game.ship.x, y - game.ship.y) < 25) continue;
    playSound('whirlpool');
    game.ship.x = anim.fromX = x;
    game.ship.y = anim.fromY = y;
    wakes = [];
    const amount = lootIn(SEA_LOOT[region.area].crate);
    gainBerry(amount);
    hidePlace();
    afterDeal();
    showToast(`The whirlpool swallows you and spits you out far away. ${formatBerry(amount)} from the sea floor landed on your deck!`, 6000);
    return;
  }
  showToast('The whirlpool dies down.');
}

// ---------- Bilder ----------
const seaArt = {
  crate: sprite(p => {
    p('#3d2210', 6, 8, 20, 17); p('#a8733c', 7, 9, 18, 15); p('#c99458', 7, 9, 18, 2);
    for (const y of [13, 18]) p('#7b4a24', 7, y, 18);
    p('#8a5a30', 10, 9, 2, 15); p('#8a5a30', 20, 9, 2, 15); p('#e8b83e', 14, 14, 4, 4); p('#7c5a20', 15, 15, 2, 2);
  }, 32, 32),
  bottle: sprite(p => {
    p('#1d4a35', 9, 12, 16, 9); p('#57b98a', 10, 13, 14, 7); p('#a8ecc9', 10, 13, 12, 2); p('#1d4a35', 24, 14, 5, 5); p('#57b98a', 24, 15, 3, 3); p('#a8733c', 27, 15, 3, 3);
    p('#f6e7bd', 12, 15, 9, 4); p('#c9a468', 13, 16, 6); p('#c9a468', 13, 18, 4);
  }, 32, 32),
  wreck: sprite(p => {
    for (let n = 0; n < 26; n++) { const top = 18 - Math.round(n * .32); p('#35200f', 3 + n, top, 1, 26 - top); if (n % 3) p('#5f3d20', 3 + n, top + 1, 1, 24 - top); }
    p('#4a2c17', 12, 2, 2, 16); p('#4a2c17', 7, 7, 12, 1); p('#b8ad92', 8, 8, 5, 6); p('#8f8670', 9, 13, 3, 2); p('#140b05', 18, 17, 5, 4); p('#140b05', 9, 20, 3, 3);
  }, 32, 32),
  castaway: sprite(p => {
    for (let n = 0; n < 5; n++) { p('#5a3418', 4 + n * 5, 20, 4, 6); p('#a8733c', 4 + n * 5, 20, 4, 2); }
    p('#e8dcc0', 6, 24, 22); p('#f0c49a', 13, 9, 6, 6); p('#5a3418', 12, 7, 8, 3); p('#e8e2d0', 12, 15, 8, 6); p('#f0c49a', 21, 6, 2, 9); p('#f0c49a', 19, 14, 3, 2); p('#1a1410', 14, 11); p('#1a1410', 17, 11);
    p('#d8322a', 21, 3, 5, 3);
  }, 32, 32),
  merchant: sprite(p => {
    p('#4a2c17', 15, 1, 2, 20); for (let n = 0; n < 5; n++) p(n % 2 ? '#f8f0e0' : '#2b9a52', 5 + n * 4, 4, 4, 12); p('#5d3a1e', 4, 3, 22);
    for (let n = 0; n < 26; n++) p(n % 4 ? '#8f592d' : '#774722', 3 + n, 20, 1, Math.min(7, 3 + Math.min(n, 25 - n))); p('#e8b83e', 3, 20, 26); p('#c99458', 7, 16, 6, 4); p('#d8322a', 20, 16, 5, 4);
  }, 32, 32),
  shadow: sprite(p => {
    for (let y = 0; y < 14; y++) for (let x = 0; x < 30; x++) { const d = Math.hypot((x - 15) / 15, (y - 7) / 7); if (d < 1) p(d < .7 ? 'rgba(4, 10, 34, .62)' : 'rgba(4, 10, 34, .35)', 1 + x, 10 + y); }
    p('#ffe14d', 22, 15, 2, 1); p('#ffe14d', 26, 15, 2, 1);
  }, 32, 32),
  whirlpool: sprite(p => {
    for (let a = 0; a < 80; a++) { const r = 1 + a * .18, x = 16 + Math.cos(a * .42) * r, y = 16 + Math.sin(a * .42) * r * .75; p(a % 3 ? '#dff5ff' : '#7bbfe6', Math.round(x), Math.round(y), 2, 1); }
    p('#0a1b3b', 14, 14, 5, 4);
  }, 32, 32),
  ghost: sprite(p => {
    const c = '#bff5e4', d = '#6fc9b0';
    p(d, 15, 2, 2, 19); for (let y = 0; y < 13; y++) for (let x = 0; x < 16; x++) if (!(y > 7 && (x * 7 + y * 3) % 5 === 0) && !(x > 10 && y > 9)) p(x < 5 ? d : c, 8 + x, 4 + y);
    stamp(p, '#24403a', 12, 7, SKULL);
    for (let n = 0; n < 26; n++) if (n % 9 !== 4) p(n % 4 ? '#4f9684' : '#3b7567', 3 + n, 20, 1, Math.min(8, 3 + Math.min(n, 25 - n)));
    p('#eafff8', 6, 22, 2, 2); p('#eafff8', 22, 22, 2, 2);
  }, 32, 32),
  chest: sprite(p => {
    p('#3d2210', 5, 9, 22, 17); p('#a8733c', 6, 10, 20, 6); p('#ffd84a', 6, 15, 20, 4); p('#fff1a8', 8, 14, 3, 2); p('#fff1a8', 15, 13, 4, 3); p('#fff1a8', 21, 14, 3, 2); p('#e0405a', 12, 14, 2, 2); p('#5ff5ff', 19, 14, 2, 2);
    p('#8f592d', 6, 19, 20, 6); p('#e8b83e', 6, 19, 20); p('#e8b83e', 14, 19, 4, 5); p('#7c5a20', 15, 21, 2, 2); p('#e8b83e', 6, 10, 2, 15); p('#e8b83e', 24, 10, 2, 15);
  }, 32, 32),
  map: sprite(p => { p('#7a5526', 0, 1, 12, 10); p('#f1dfb4', 1, 2, 10, 8); p('#c9a468', 3, 4, 3, 2); p('#c9a468', 2, 7, 2, 2); p('#b3201a', 7, 5); p('#b3201a', 9, 5); p('#b3201a', 8, 6); p('#b3201a', 7, 7); p('#b3201a', 9, 7); }, 12, 12),
  // Seekönig im Kampf: Hals und zwei Bögen ragen aus dem Wasser
  seaKing: sprite(p => {
    const [dark, mid, light, belly] = ['#0f3b46', '#1f6f78', '#46a89c', '#d9eec2'];
    const arch = (cx, r, base) => { for (let a = 0; a <= 60; a++) { const t = Math.PI * a / 60, x = cx - Math.cos(t) * r, y = base - Math.sin(t) * r; p(dark, Math.round(x) - 4, Math.round(y) - 4, 9, 9); } for (let a = 0; a <= 60; a++) { const t = Math.PI * a / 60, x = cx - Math.cos(t) * r, y = base - Math.sin(t) * r; p(a % 6 < 3 ? mid : light, Math.round(x) - 3, Math.round(y) - 3, 7, 7); } };
    arch(17, 10, 62); arch(40, 13, 62);
    for (let y = 18; y < 62; y++) { const x = 60 + Math.round(Math.sin(y / 9) * 4); p(dark, x - 7, y, 14); p(mid, x - 6, y, 8); p(belly, x + 2, y, 4); if (y % 5 === 0) p(light, x - 6, y, 8, 2); }
    p(dark, 50, 4, 26, 17); p(mid, 51, 5, 24, 9); p(light, 53, 5, 18, 2); p(belly, 55, 14, 20, 6); p('#3a1016', 62, 13, 14, 3); for (const x of [63, 67, 71, 74]) p('#ffffff', x, 13, 2, 2);
    p('#ffe14d', 65, 7, 4, 4); p('#1a1410', 67, 8, 2, 3); p('#e8b83e', 51, 0, 3, 6); p('#e8b83e', 58, 0, 3, 5);
    for (let n = 0; n < 5; n++) p('#e2645a', 48 + (n % 2), 14 + n * 6, 4, 4);
  }, 78, 62),
};
seaArt.seaKingShadow = seaArt.shadow;
const sightingArt = kind => (kind === 'seaKing' ? seaArt.shadow : seaArt[kind]);

on('drawMap', (g, camX, camY, now) => {
  for (const s of game.sightings) {
    const x = s.x * TILE - camX, y = s.y * TILE - camY;
    if (x < -TILE || y < -TILE || x > canvas.width || y > canvas.height) continue;
    const art = sightingArt(s.kind), bob = Math.round(Math.sin(now / 480 + s.x) * 2), fading = s.left < 8000 && now % 600 < 260;
    g.globalAlpha = fading ? .35 : s.kind === 'ghost' ? .78 + .15 * Math.sin(now / 400) : 1;
    if (s.kind === 'whirlpool') {
      g.save();
      g.translate(x + 16, y + 16);
      g.rotate(Math.floor(now / 90) * .3);
      g.drawImage(art, -22, -22, 44, 44);
      g.restore();
    } else if (s.kind === 'seaKing') g.drawImage(art, x - 12 + Math.round(Math.sin(now / 900) * 5), y - 6, 56, 48);
    else g.drawImage(art, x, y + bob - 3);
    g.globalAlpha = fading ? .3 : .8;
    g.fillStyle = '#ffffff';
    if (s.kind !== 'whirlpool' && s.kind !== 'seaKing') for (let n = 0; n < 5; n++) if ((n + Math.floor(now / 200)) % 3) g.fillRect(x + 4 + n * 5, y + 24 + n % 2, 4, 1);
    g.globalAlpha = 1;
    // kleiner Funke, damit man es im Wasser findet
    const spark = Math.floor(now / 160 + s.x) % 9;
    if (spark < 3) { g.fillStyle = '#fff6c8'; g.fillRect(x + 25, y + 2 - spark, 1, 3 + spark * 2); g.fillRect(x + 24 - spark, y + 3, 3 + spark * 2, 1); }
  }
});
on('drawMini', (g, now) => {
  if (now % 800 < 500) for (const s of game.sightings) { g.fillStyle = '#000'; g.fillRect(s.x - 2, s.y - 2, 5, 5); g.fillStyle = '#ffb52e'; g.fillRect(s.x - 1, s.y - 1, 3, 3); }
});
