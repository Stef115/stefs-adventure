// ---------- Legenden: 15 feste Persönlichkeiten mit eigenem Gesicht, Steckbrief und einer Fähigkeit, die sonst niemand hat ----------
// game.legends[id] = { state, met, heard, beaten, back, person, at?, friend?, lostAtk?, seen? }
//   state: 'away' gerade nirgends · 'here' irgendwo in diesem Meer zu treffen · 'crew' an Bord oder als Wache auf einer Insel · 'dead' für immer verloren
//   back: Spielzeit in ms, bis sie wieder auftauchen darf · person: solange sie nicht zur Crew gehört, trägt legend = id
//   at: ihre Insel [x, y]. Captains stehen stattdessen als ship.legend = id in game.ships, Treibende als Sichtung 'legend_<id>' in game.sightings.
//   friend: war schon einmal an Bord und kommt ohne Bedingung zurück · seen: in diesem Auftritt schon angesprochen
// game.legendSea: Meer, in dem sie gerade verteilt sind · game.rumourLuck: neue Inseln seit dem letzten Gerücht
// Ein neues Gesicht braucht nur einen Eintrag in LEGENDS und in LEGEND_LOOKS.
//   sea: ab diesem Gebiet, in späteren taucht sie auch noch auf · place: wo man sie trifft, siehe LEGEND_SPOTS
//   atk ohne Haki, Frucht und Waffe · grit: im Kampf ist sie nie schwächer als dieser Anteil der eigenen Crew · mates: Leute auf ihrem Schiff
//   joins: Bedingungen aus LEGEND_TERMS · gift: Fähigkeit im Kampf, siehe playRound (js/tactics.js). Alles andere hängt sich unten mit tune und on ein.
const LEGENDS_ABOARD = 5;            // mehr passen nicht zusammen auf ein Schiff, weitere können Inseln bewachen
const LEGEND_SEAS = ['ocean', 'grand', 'newWorld'];
const LEGEND_MIN_ATK = [0, 70, 150]; // wer erst in einem späteren Meer auftaucht, hat mindestens so viel eigene ATK
const LEGEND_BACK_MS = [150e3, 240e3], LEGEND_RETRY_MS = 6e3, LEGEND_LIFE_MS = 120e3;
const LEGEND_GROWTH = 1.1;           // nach jeder Niederlage kommt sie stärker wieder
const LEGEND_TOLL = .2;              // so viel Berry kostet eine Niederlage gegen sie, das Spiel ist danach nie vorbei
const LEGEND_LOOT = { ocean: 2e6, grand: 12e6, newWorld: 40e6 };
const RUMOUR_CHANCE = .35, RUMOUR_SURE = 3;
const FREE_WINS = 3;                 // so oft muss man jemanden besiegen, dem sonst das Kopfgeld zu niedrig ist

const LEGENDS = {
  mirelle: { name: 'Mirelle Pocket', title: 'The Honest Thief', line: 'She always leaves a receipt.', she: true, sea: 0, place: 'shop', atk: 45, weapon: { name: 'Flintlock Pistol', atk: 15 }, grit: .65, joins: { beat: 2 },
    gift: 'Under the Counter', text: 'Once per shop, she swaps the weapon on offer or refills an empty shelf.', hint: 'Hangs around shops in the four oceans.' },
  barnaby: { name: 'Barnaby Rusk', title: 'The Unsinkable', line: 'Nine shipwrecks. Zero funerals.', sea: 0, place: 'raft', atk: 52, weapon: { name: 'Harpoon', atk: 18 }, joins: { ship: 1 },
    gift: 'Not Today', text: 'Once per round-by-round fight, a blow that would sink you leaves you at 1 health, if you had at least 20.', fight: { unsinkable: true }, hint: 'Lost his ship again. Watch out for rafts.' },
  tansy: { name: 'Tansy Quill', title: 'The Mapmaker', line: 'Knows where you buried it.', she: true, sea: 0, place: 'island', from: 10, atk: 40, joins: { maps: 1 },
    gift: 'The Next X', text: 'Each treasure you dive for hides another map, up to three in a row.', hint: 'Only talks to sailors who have visited 10 islands.' },
  hachiro: { name: 'Hachiro Namida', title: 'The War Drum', line: 'You hear him before you lose.', sea: 0, place: 'ship', level: 1, mates: 3, atk: 50, haki: ['armament'], grit: .7, joins: { beat: 2 },
    gift: 'Three-Beat', text: 'Use all three basic moves in three rounds to gain 2 spirit.', fight: { rhythm: true }, hint: 'A captain in the four oceans. Listen for the drums.' },
  odile: { name: 'Odile Crowe', title: 'The Quiet Bell', line: 'Left the marines without a word.', she: true, sea: 0, place: 'base', atk: 60, weapon: { name: 'Iron Sword', atk: 15 }, joins: { islands: 3 },
    gift: 'Watch Bell', text: 'While she guards an island, your islands keep earning even under attack.', hint: 'Take a marine base, or rule four islands, and she will find you.' },
  shiori: { name: 'Shiori Vale', title: 'Two Moves Ahead', line: 'She has already read this poster.', she: true, sea: 1, place: 'island', from: 5, atk: 75, haki: ['observation'], grit: .7, joins: { bounty: 60e6, rank: 1 },
    gift: 'Second Sight', text: 'Your lookout also reports the round after this one.', fight: { foresight: true }, hint: 'Waits on the Grand Line, after your fifth island there.' },
  bram: { name: 'Bram Okoro', title: 'The Walking Anvil', line: 'Do not park next to him.', sea: 1, place: 'ship', level: 2, mates: 8, atk: 100, role: 'shipwright', haki: ['armament'], weapon: { name: 'War Hammer', atk: 50 }, grit: .75, joins: { beat: 2, ship: 2 },
    gift: 'Right of Way', text: 'Against a smaller ship, a lost boarding clash counts as a draw.', fight: { heavy: true }, hint: 'His Galleon blocks the way on the Grand Line.' },
  fennick: { name: 'Fennick Loa', title: 'The Paper Fox', line: 'This may not be his face.', sea: 1, place: 'prisoner', atk: 80, fruit: 'paramecia', grit: .7, joins: { bounty: 80e6, rank: 1 },
    gift: 'Wrong Poster', text: 'You can send marine hunters away for free, but the next ones come twice as fast.', hint: 'Sits in chains on a marine ship. Beat them on the Grand Line, hunters first.' },
  veshna: { name: 'Veshna Moor', title: 'The Bitter Cure', line: 'First dose free.', she: true, sea: 1, place: 'raft', atk: 70, role: 'doctor', haki: ['observation'], joins: { potions: 10 },
    gift: 'Slow Poison', text: 'Win a clash with cover, and the enemy loses 5 health in each of the next three rounds.', fight: { poison: true }, hint: 'Drifts on a raft somewhere on the Grand Line.' },
  tatsuo: { name: 'Tatsuo Ganseki', title: 'The Chained Giant', line: 'The chains are a courtesy.', sea: 1, place: 'base', atk: 110, haki: ['armament'], fruit: 'zoan', grit: .75, joins: { beat: 2 },
    gift: 'Return to Sender', text: 'Take cover against a huge attack, and he throws up to 15 damage back.', fight: { sender: true }, hint: 'Locked up in a marine base on the Grand Line. Owning four islands also gets you his attention.' },
  ilsabet: { name: 'Ilsabet Thorne', title: 'The Second Reader', line: 'Never loses the same fight twice.', she: true, sea: 2, place: 'stone', atk: 150, role: 'archaeologist', haki: ['observation'], weapon: { name: 'Dragon Bow', atk: 120 }, joins: { reds: 2 },
    gift: 'Bookmark', text: 'Once per enemy, you can fight again right after a retreat, and they only recover half of the damage you did.', hint: 'Comes to study any Poneglyph on your islands in the New World.' },
  pema: { name: 'Pema Sundrop', title: 'The Last Supper', line: 'Nobody leaves hungry. Few leave.', she: true, sea: 2, place: 'own', atk: 170, role: 'cook', haki: ['armament'], grit: .8, joins: { islands: 5, bounty: 300e6, rank: 2 },
    gift: 'Dish of the Day', text: 'Before a round-by-round fight, choose 1 extra spirit, a 10% sharper lookout, or 15 health when you first fall below half.', hint: 'Opens her kitchen on one of your islands in the New World.' },
  raizen: { name: 'Raizen Akatori', title: 'The Patient Blade', line: 'He is waiting for you to blink.', sea: 2, place: 'ship', level: 1, mates: 0, atk: 220, haki: ['armament', 'observation'], weapon: { name: 'Last Word', atk: 240, rare: true }, grit: .85, joins: { beat: 3 },
    gift: 'Stillness', text: 'Every draw in a round-by-round fight counts as a clash you won.', fight: { stillness: true }, hint: 'Sails the New World all alone, and nobody stops him.' },
  cassia: { name: 'Cassia Vorn', title: 'The Kingmaker', line: 'Four thrones. Her choice.', she: true, sea: 2, place: 'throne', atk: 160, haki: ['armament', 'observation', 'conqueror'], grit: .85, joins: { bounty: 500e6, rank: 2 },
    gift: 'Chosen', text: 'After a masterful victory over pirates, pick one of them who joins for certain. Not Emperors or legends.', hint: 'Appears where an Emperor has fallen.' },
  sazan: { name: 'Sazan Yoruno', title: 'The Man from Yesterday', line: 'Wanted since next Tuesday.', sea: 2, place: 'ghost', level: 1, mates: 0, atk: 180, haki: ['observation'], fruit: 'paramecia', grit: .52, joins: { masterful: 2 },
    gift: 'Once More', text: 'Once per round-by-round fight, undo the last round and learn what they were up to.', fight: { rewind: true }, hint: 'Look for a ghost ship in the New World.' },
};
const LEGEND_IDS = Object.keys(LEGENDS);
const LEGEND_RANKS = ['Rookie', 'Supernova', 'Warlord', 'Emperor'];
const afloat = id => ['raft', 'ghost'].includes(LEGENDS[id].place);
const visitedHere = () => game.islands.filter(i => i.visited && inMySea(i)).length;
const freeSpot = i => !i.enemy && i.kind !== 'deep' && inMySea(i);

// Inseln, auf denen jemand auftauchen kann. Wer keine findet, versucht es später noch einmal.
const LEGEND_SPOTS = {
  shop: i => freeSpot(i) && islandShape(i).length > 1,
  island: freeSpot,
  base: i => freeSpot(i) && !!i.own && myTerritories().length >= 4,       // sonst direkt auf der eroberten Marinebasis, siehe on('win')
  own: i => freeSpot(i) && !!i.own,
  stone: i => freeSpot(i) && !!i.own && !!i.poneglyph,
  throne: i => freeSpot(i) && !!i.red && i.emperorDue === undefined,
};

// ---------- Spielstand ----------
const newLegendPerson = id => { const { name, atk, role = null, haki = [], fruit = null, weapon } = LEGENDS[id]; return { name, atk, role, haki: [...haki], fruit, ...(weapon && { weapon: { ...weapon } }), legend: id }; };
const crewAndGuards = g => [...g.crew.members, ...g.islands.flatMap(i => i.own?.guards?.members || [])];
on('game', g => {
  g.legends ??= {};
  g.legendSea ??= null;
  g.rumourLuck ??= 0;
  for (const id of LEGEND_IDS) g.legends[id] ??= { state: 'away', met: false, heard: false, beaten: 0, back: afloat(id) ? randInt(60e3, 180e3) : 0, person: newLegendPerson(id) };
});
saveChecks.push((g, { num, list, text, person }) => {
  const isLegend = id => Object.hasOwn(LEGENDS, id), members = crewAndGuards(g).filter(m => m.legend !== undefined);
  return !!g.legends && LEGEND_IDS.every(id => {
    const r = g.legends[id], mine = members.filter(m => m.legend === id).length, ships = g.ships.filter(s => s.legend === id).length;
    return !!r && ['away', 'here', 'crew', 'dead'].includes(r.state) && num(r.beaten) && Number.isFinite(r.back) && mine === (r.state === 'crew' ? 1 : 0) && ships <= (r.state === 'here' ? 1 : 0)
      && (['crew', 'dead'].includes(r.state) || person(r.person) && r.person.legend === id) && (r.at === undefined || list(r.at) && g.islands.some(i => i.x === r.at[0] && i.y === r.at[1]));
  }) && members.every(m => isLegend(m.legend)) && g.crew.members.filter(m => m.legend).length <= LEGENDS_ABOARD && g.ships.every(s => s.legend === undefined || isLegend(s.legend))
    && g.islands.every(i => i.rumour === undefined || i.rumour === null || isLegend(i.rumour)) && num(g.rumourLuck) && (g.legendSea === null || text(g.legendSea));
});

const legendAboard = id => game.crew.members.some(m => m.legend === id);
const legendsAboard = () => game.crew.members.filter(m => m.legend).length;
const legendShip = id => game.ships.find(s => s.legend === id);
const legendIsland = id => { const { at } = game.legends[id]; return at && game.islands.find(i => i.x === at[0] && i.y === at[1]); };
const legendsOn = island => LEGEND_IDS.filter(id => game.legends[id].state === 'here' && legendIsland(id) === island);
const legendArea = () => { const name = regionName(game.ship.x, game.ship.y); return name === NAMES.newWorld ? 2 : name === NAMES.grand ? 1 : [NAMES.pass, NAMES.deep].includes(name) ? -1 : 0; };

// ---------- Auftauchen und verschwinden ----------
function hideLegend(id, back = randInt(...LEGEND_BACK_MS)) {
  const r = game.legends[id], ship = legendShip(id);
  if (ship) removeShip(ship);
  game.sightings = game.sightings.filter(s => s.kind !== 'legend_' + id);
  Object.assign(r, { state: 'away', back });
  delete r.at;
  delete r.seen;
  unsaved = true;
}
function showLegendOn(id, island) {
  settleIsland(island);
  if (LEGENDS[id].place === 'shop' && !island.services.includes('shop')) { island.services.push('shop'); stockShop(island); stockWeapon(island); }
  Object.assign(game.legends[id], { state: 'here', at: [island.x, island.y] });
  unsaved = true;
}
// Auf der Grand Line liegt alles auf der eigenen Route und möglichst noch vor dem Schiff
function legendWay({ x, y }) {
  if (legendArea() !== 1 || !game.log) return true;
  return Math.abs(y - CY - ROUTE_LANES[game.log.route]) <= 5 && x > game.ship.x + 6;
}
// Gibt false zurück, wenn es gerade nicht geht
function placeLegend(id) {
  const { place, from = 0, level = 0, mates = 0, name } = LEGENDS[id], r = game.legends[id], area = legendArea(), distance = p => Math.hypot(p.x - game.ship.x, p.y - game.ship.y);
  if (r.lostAtk !== undefined && !canRematch(r) && !termsMet(id)) return false;
  if (afloat(id)) {
    if (!spawnSighting('legend_' + id)) return false;
    game.sightings.at(-1).left = LEGEND_LIFE_MS;
    r.state = 'here';
    r.heard = true;
    return true;
  }
  if (area > 0) r.person.atk = Math.max(r.person.atk, LEGEND_MIN_ATK[area]);
  if (place === 'ship' && !r.friend) {
    const region = currentRegion(), { blocked } = shipBlocker(game.islands, game.ships, game.ship), far = p => distance(p) > 16;
    if (!region) return false;
    const ship = placeShip(region, blocked, usedCrewNames(), 1500, (x, y) => far({ x, y }) && legendWay({ x, y }) && (!r.met || distance({ x, y }) < 60), 'pirates') || placeShip(region, blocked, usedCrewNames(), 1500, (x, y) => far({ x, y }), 'pirates');
    if (!ship) return false;
    const range = atkRange(LEGEND_SEAS[area], area ? .5 : 0), crew = Array.from({ length: mates }, () => randomFighter(LEGEND_SEAS[area], range).name).map(mate => ({ name: mate, atk: randInt(...range), role: null, haki: [], fruit: null }));
    addShip(Object.assign(ship, { level, name: `Crew of ${name}`, crew: [{ ...r.person }, ...crew], berry: roundBerry(LEGEND_LOOT[LEGEND_SEAS[area]] * (.7 + Math.random() * .6)), legend: id, ...(r.lostAtk !== undefined && { lostAtk: r.lostAtk }) }));
    r.state = 'here';
  } else {
    // In späteren Meeren und bei alten Bekannten reicht jede freie Insel, denn die passende gibt es dort vielleicht nicht
    const later = r.friend || LEGEND_SEAS[area] !== LEGEND_SEAS[LEGENDS[id].sea], fits = later ? freeSpot : LEGEND_SPOTS[place];
    if (!later && !fits || visitedHere() < (later ? Math.min(from, 3) : from)) return false;
    const taken = i => legendsOn(i).length || i === placeUnderShip(), free = game.islands.filter(i => (fits || freeSpot)(i) && !taken(i) && !isOffRoute(i));
    const groups = [free.filter(i => !i.visited && distance(i) > 14 && legendWay(i)), free.filter(i => distance(i) > 14), free], spots = (place === 'throne' && !later ? [free] : groups).find(l => l.length);
    if (!spots) return false;
    const near = spots.sort((a, b) => distance(a) - distance(b)).slice(0, r.met ? 6 : 25);
    showLegendOn(id, pick(near));
    if (['own', 'stone', 'throne', 'base'].includes(place) && !later) { r.heard = true; showToast(`A stranger is waiting for you on ${legendIsland(id).name}. They say it is somebody famous!`, 7000); }
  }
  if (r.met) { r.heard = true; showToast(`${name} is back: ${legendPlace(id)}!`, 6500); }
  unsaved = true;
  drawMiniBase();
  return true;
}
// Neues Meer: alle, die noch zu treffen sind, ziehen mit um. Die von hier sind sofort da, die verpassten kommen nach und nach.
function moveLegends(sea) {
  const area = legendArea();
  let late = 0;
  for (const id of LEGEND_IDS) {
    const r = game.legends[id];
    if (!['away', 'here'].includes(r.state)) continue;
    const wait = LEGENDS[id].sea === area ? (afloat(id) ? randInt(60e3, 180e3) : 0) : LEGENDS[id].sea < area && !r.friend ? 60e3 * ++late : 20e3;
    hideLegend(id, wait);
    if (!r.met) r.heard = false;
  }
  game.legendSea = sea;
}
on('tick', passed => {
  const area = legendArea(), sea = regionName(game.ship.x, game.ship.y);
  if (area < 0 || area === 1 && !game.log) return;      // unterwegs, oder die Route ist noch nicht gewählt
  if (game.legendSea !== sea) moveLegends(sea);
  for (const id of LEGEND_IDS) {
    const r = game.legends[id];
    if (r.state === 'here' && !legendShip(id) && !r.at && !game.sightings.some(s => s.kind === 'legend_' + id)) hideLegend(id);      // vorbeigetrieben
    if (r.state !== 'away' || LEGENDS[id].sea > area || LEGENDS[id].place === 'prisoner' && !r.friend) continue;
    r.back -= passed;
    if (r.back <= 0 && !placeLegend(id)) r.back = LEGEND_RETRY_MS;
  }
});

// ---------- Gerüchte: neue Inseln verraten manchmal, wo jemand steckt ----------
function nearestName({ x, y }) {
  const near = game.islands.filter(inMySea).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  return `${near.name} (X ${x}, Y ${y})`;
}
function legendPlace(id) {
  const ship = legendShip(id), island = legendIsland(id), raft = game.sightings.find(s => s.kind === 'legend_' + id);
  return ship ? `at sea near ${nearestName(ship)}` : island ? `on ${island.name} (X ${island.x}, Y ${island.y})` : raft ? `drifting near ${nearestName(raft)}` : 'nowhere to be seen right now';
}
function hearRumour(island) {
  if (island.enemy || island.rumour !== undefined) return;
  const secret = LEGEND_IDS.filter(id => { const r = game.legends[id]; return r.state === 'here' && !r.heard && !r.met && legendIsland(id) !== island; });
  if (!secret.length) return;
  island.rumour = null;
  unsaved = true;
  if (Math.random() >= RUMOUR_CHANCE && ++game.rumourLuck < RUMOUR_SURE) return;
  game.rumourLuck = 0;
  island.rumour = pick(secret);
  game.legends[island.rumour].heard = true;
}

// ---------- Bedingungen ----------
const pronoun = id => LEGENDS[id].she ? { they: 'she', them: 'her', their: 'her' } : { they: 'he', them: 'him', their: 'his' };
const captainBounty = () => bountyOf(game.crew.members[0]);
// Je Bedingung: [erfüllt, Text]. pay nimmt beim Beitritt etwas weg.
const LEGEND_TERMS = {
  beat: (n, id, r) => [r.beaten >= n, `Beat ${pronoun(id).them} ${n} times (${Math.min(n, r.beaten)} of ${n})`],
  masterful: (n, id, r) => [r.beaten >= n, `Beat ${pronoun(id).them} ${n} times with at least ${MASTERFUL} health left (${Math.min(n, r.beaten)} of ${n})`],
  ship: n => [game.shipLevel >= n, `Own a ${SHIPS[n].name}`],
  maps: () => [game.maps.length > 0, 'Give away one treasure map'],
  potions: n => [game.potions >= n, `Give away ${n} potions (you have ${game.potions})`],
  islands: n => [myTerritories().length >= n, `Rule ${n} islands in this sea (${Math.min(n, myTerritories().length)} of ${n})`],
  reds: n => [redsRead() >= n, `Read ${n} red Poneglyphs (${Math.min(n, redsRead())} of ${n})`],
  bounty(n, id, r) {
    const { rank } = LEGENDS[id].joins, titles = game.rank === undefined ? '' : `Be ${rank === 1 ? 'a' : 'at least a'} ${LEGEND_RANKS[rank]}, or have`;
    return [(game.rank || 0) >= rank || captainBounty() >= n || r.beaten >= FREE_WINS,
      `${titles || 'Have'} a bounty of ${n.toLocaleString('en-US')} (yours: ${captainBounty().toLocaleString('en-US')}), or beat ${pronoun(id).them} ${FREE_WINS} times (${Math.min(FREE_WINS, r.beaten)} of ${FREE_WINS})`];
  },
};
const legendTerms = id => game.legends[id].friend ? [] : Object.entries(LEGENDS[id].joins).filter(([term]) => term !== 'rank').map(([term, n]) => LEGEND_TERMS[term](n, id, game.legends[id]));
const termsMet = id => legendTerms(id).every(([met]) => met);
const isDuelist = id => { const { joins } = LEGENDS[id]; return !!(joins.beat || joins.masterful || joins.bounty); };
function termList(id) {
  const list = element('ul', 'legendTerms'), terms = legendTerms(id);
  if (!terms.length) list.append(element('li', 'done', 'An old friend. Joins you without any conditions.'));
  list.append(...terms.map(([met, text]) => element('li', met ? 'done' : '', text)));
  return list;
}
const giftLine = (id, named = false) => { const line = element('p', 'legendGift'); line.append(element('b', '', `${named ? `${LEGENDS[id].name}, ` : ''}${LEGENDS[id].gift}: `), LEGENDS[id].text); return line; };

// ---------- Begegnung ----------
const meetingPerson = id => legendShip(id)?.crew[0] || game.legends[id].person;
// Was gerade im Weg steht, oder ''
const boardingProblem = () => legendsAboard() >= LEGENDS_ABOARD ? `${LEGENDS_ABOARD} legends are aboard, and no ship holds more. Leave one as a guard on an island first.` : crewIsFull() ? 'Your crew is full. Make room first.' : '';
function noteMeeting(id) {
  const r = game.legends[id];
  r.seen = r.heard = true;
  unsaved = true;
  if (r.met) return;
  r.met = true;
  emit('legend', { person: meetingPerson(id), what: 'met' });
}
function meetLegend(id) {
  const r = game.legends[id], { place } = LEGENDS[id], ship = legendShip(id), first = !r.met, ready = termsMet(id), problem = boardingProblem(), duel = isDuelist(id) && !ready, can = canRematch(ship || r);
  if (!['here', 'away'].includes(r.state)) return;
  releaseKeys();
  noteMeeting(id);
  playSound(first ? 'magic' : 'spot');
  const foe = duel ? legendFoe(id) : null, chance = foe && Math.round(battleChance(foe) * 100), who = pronoun(id), facts = element('div', 'legendFacts');
  facts.append(...legendAbout(id));
  if (duel && can) facts.append(element('p', '', `${place === 'ship' ? 'This fight' : 'A duel'}: ${sumAtk(foe.crew)} ATK against your ${crewAtk()}. ${chanceText(chance)}`),
    element('p', 'label', `Lose and it costs you ${LEGEND_TOLL * 100}% of your Berry, but nobody dies.`), ...threatBox(foe));
  if (duel && !can) facts.append(element('p', 'warning', `${LEGENDS[id].name} beat you. ${rematchText(ship || r)}`));
  if (ready && problem) facts.append(element('p', 'warning', problem));
  const view = element('div', 'legendMeet'), join = { label: r.friend ? 'Welcome back!' : 'Welcome aboard!', action: () => joinLegend(id) };
  view.append(legendPoster(id), facts);
  const leave = { label: ship ? 'Sail away' : place === 'prisoner' || afloat(id) ? 'Let them go' : 'Not now', action: () => { if (!ship && !r.at) hideLegend(id); afterDeal(); } };
  ask({
    title: first ? `You have met a legend!` : `${LEGENDS[id].name}, ${LEGENDS[id].title}`, content: view, mustChoose: true,
    text: { ship: 'A ship under a golden flag blocks your way.', raft: 'Somebody on a raft waves at you as if you were late.', ghost: 'A pale ship drifts out of the fog. Its captain is very much alive.', prisoner: 'You open the last cell on the marine ship.' }[r.friend || !first ? '' : place] || (ready ? `"I was hoping you would come."` : ''),
    buttons: [...(ready && !problem ? [join] : []), ...(ready && problem && legendsAboard() < LEGENDS_ABOARD && game.crew.members.length > 1 ? [{ label: 'Make room', action: () => makeRoom(id) }] : []), ...(duel && can ? fightButtons(foe, 'Fight') : []), leave],
  });
}
function legendPoster(id) {
  const r = game.legends[id], person = r.state === 'crew' ? crewAndGuards(game).find(m => m.legend === id) : r.state === 'dead' ? newLegendPerson(id) : meetingPerson(id);
  return posterView(person);
}
function legendAbout(id) {
  return [giftLine(id), element('div', 'label', 'What it takes:'), termList(id)];
}
tune('poster', (poster, { name, legend }) => {
  if (!legend) return poster;
  poster.classList.add('legendPoster');
  poster.querySelector('.posterName').after(element('div', 'posterTitle', `"${LEGENDS[legend].title}"`));
  poster.querySelector('.posterMarine').before(element('div', 'posterLine', LEGENDS[legend].line));
  return poster;
});
// Platz schaffen: jemanden degradieren, danach geht es mit der Begegnung weiter
function makeRoom(id) {
  const list = element('ul', 'members');
  list.append(...game.crew.members.slice(1).filter(m => !m.legend).map(member => {
    const row = memberRow(member, false);
    row.append(button('Demote', true, () => ask({
      title: `Demote ${member.name}?`, mustChoose: true, text: `They become a lower tier member with ${lowerTierAtk(member)} ATK and cannot be promoted again.${demoteLoss(member)}`,
      buttons: [{ label: 'Yes, demote', action: () => { demote(member); meetLegend(id); } }, { label: 'No', action: () => makeRoom(id) }],
    })));
    return row;
  }));
  ask({ title: `Make room for ${LEGENDS[id].name}`, content: list, mustChoose: true, buttons: [{ label: 'Back', action: () => meetLegend(id) }] });
}
function takeAboard(id) {
  const r = game.legends[id], { person } = r, { maps, potions } = r.friend ? {} : LEGENDS[id].joins;
  if (maps) game.maps.shift();
  if (potions) game.potions -= potions;
  hideLegend(id);
  Object.assign(r, { state: 'crew', friend: true });
  delete r.person;
  delete r.lostAtk;
  game.crew.members.push(person);
  emit('legend', { person, what: 'joined' });
  afterDeal();
}
function joinLegend(id) {
  const r = game.legends[id];
  if (!['here', 'away'].includes(r.state) || !termsMet(id) || boardingProblem()) return;
  takeAboard(id);
  playSound('win');
  const view = element('div');
  view.append(legendPoster(id), giftLine(id));
  if (id === 'odile') view.append(element('p', 'fresh', 'Leave her as a guard on one of your islands, and it works.'));
  ask({ title: `${LEGENDS[id].name} joins your crew!`, content: view, buttons: [{ label: 'Set sail together' }] });
}

// Gegner für den Kampf. Ihre Stärke passt sich nach oben an, aber nur für diesen Kampf.
function legendFoe(id) {
  const r = game.legends[id], ship = legendShip(id), { level = 1, grit = .7 } = LEGENDS[id], crew = (ship?.crew || [r.person]).map(m => ({ ...m })), [chief] = crew;
  const missing = Math.round(crewAtk() * Math.min(.95, grit + r.beaten * .03)) - sumAtk(crew);
  if (missing > 0) chief.atk += Math.ceil(missing / 2 ** chief.haki.length);
  const { x, y } = ship || game.ship, foe = { x, y, level, name: ship?.name || LEGENDS[id].name, faction: 'pirates', crew, berry: ship?.berry || 0, legend: id };
  if (LEGENDS[id].place === 'ghost') foe.art = seaArt.ghost;
  foe.finish = (won, view, share) => endLegendFight(id, foe, won, view, share);
  return foe;
}
function endLegendFight(id, foe, won, view, share) {
  const r = game.legends[id], ship = legendShip(id), who = pronoun(id), { name, joins } = LEGENDS[id], area = LEGEND_SEAS[legendArea()] || 'grand';
  view.prepend(element('div', `battleResult ${won ? 'win' : 'loss'}`, won ? 'Win' : 'Loss'));
  if (!won) {
    const lost = roundBerry(game.berry * LEGEND_TOLL);
    game.berry -= lost;
    r.lostAtk = fullCrewAtk();
    if (ship) { ship.lostAtk = r.lostAtk; ship.berry += lost; } else if (!r.at) hideLegend(id);
    playSound('lose');
    afterDeal();
    return ask({ title: `${name} beat you`, text: `"Come back when you are ready."${lost ? ` It cost you ${formatBerry(lost)}.` : ''} Everybody is alive. ${rematchText(r)}`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
  }
  const strength = sumAtk(foe.crew) / crewAtk(), counts = !joins.masterful || share > 1, mates = ship ? ship.crew.slice(1) : [], loot = ship ? ship.berry : roundBerry(LEGEND_LOOT[area] * .6);
  if (counts) r.beaten++;
  delete r.lostAtk;
  const gained = train(wildlifeGain(sumAtk(foe.crew)) * 8 * share);
  game.berry += loot;
  playSound('win');
  emit('legend', { person: r.person, what: 'beaten' });
  r.person.atk = Math.ceil(r.person.atk * LEGEND_GROWTH);
  if (ship) emit('win', { place: foe, enemy: { ...foe, name: foe.name }, gained, view, marine: false, defended: false, strength });
  const ready = termsMet(id);
  hideLegend(id, ready ? 60e3 : undefined);
  view.append(...(ready ? [] : [giftLine(id)]), element('p', counts ? 'fresh' : 'warning', ready ? `${name} lays down ${who.their} weapon: "You have earned it."`
    : counts ? `${name} is not convinced yet, but will be back, and stronger.` : `${name} only respects a masterful victory, with at least ${MASTERFUL} health left. ${who.they === 'she' ? 'She' : 'He'} will be back.`), ...(ready ? [] : [termList(id)]));
  if (mates.length) view.append(offerList(mates.filter(m => Math.random() < joinChance(fullAtk(m))), mates));
  afterDeal();
  ask({ title: `You beat ${name}!`, text: `You take ${formatBerry(loot)}. ${gained ? `Your crew gained ${gained} ATK.` : 'Your crew learned a little.'}`, content: view, mustChoose: true,
    buttons: [{ label: ready ? 'Talk' : 'Continue', action: () => { if (ready) meetLegend(id); } }] });
}
// Rückzug aus einem Kampf gegen eine Legende: Geld und die Zahl für die Revanche liegen bei ihr, nicht beim Gegner auf Zeit
on('retreat', ({ place, enemy }) => {
  const r = game.legends[place.legend], ship = r && legendShip(place.legend);
  if (!r) return;
  r.lostAtk = enemy.lostAtk;
  if (ship) Object.assign(ship, { lostAtk: enemy.lostAtk, berry: enemy.berry });
  if (!ship && !r.at) hideLegend(place.legend);
});

// Wer wo aufs Treffen wartet: das Fenster geht auf, sobald kein anderes mehr offen ist
let legendWaiting = null;
on('start', () => { legendWaiting = null; });
tune('askForBattle', (handled, place) => {
  if (!place.legend || !place.crew || !Object.hasOwn(LEGENDS, place.legend)) return handled;
  meetLegend(place.legend);
  return true;
});
on('dock', island => {
  if (island.enemy) return;
  hearRumour(island);
  legendWaiting = legendsOn(island).find(id => !game.legends[id].seen) || null;
  if (shownPlace === island) showPlace(island);
});
on('win', ({ place, enemy, marine, defended, view }) => {
  const area = legendArea(), isAway = id => game.legends[id].state === 'away' && LEGENDS[id].sea <= area && !game.legends[id].friend;
  if (!place.crew && !defended) {
    if (marine) {
      const id = LEGEND_IDS.find(id => LEGENDS[id].place === 'base' && isAway(id) && canRematch(game.legends[id]));
      if (id) { showLegendOn(id, place); view.append(element('p', 'fresh', 'Somebody in the base wants to talk to you.')); }
    }
    hearRumour(place);
    legendWaiting = legendsOn(place)[0] || null;
    showPlace(place);
  }
  if (marine && place.crew && area > 0 && isAway('fennick') && game.legends.fennick.back <= 0 && canRematch(game.legends.fennick) && (place.hunter || Math.random() < .35)) {
    legendWaiting = 'fennick';
    view.append(element('p', 'fresh', 'There is a prisoner on their ship!'));
  }
});
on('tick', passed => { const r = game.legends.fennick; if (r.state === 'away' && r.back > 0 && !r.friend) r.back -= passed; });
on('idle', () => {
  if (!legendWaiting) return;
  const id = legendWaiting, here = placeUnderShip();
  legendWaiting = null;
  if (game.legends[id].state === 'here' ? here && legendIsland(id) === here && !here.enemy : LEGENDS[id].place === 'prisoner') meetLegend(id);
});
for (const id of LEGEND_IDS.filter(afloat)) {
  SIGHTINGS['legend_' + id] = { name: LEGENDS[id].place === 'raft' ? 'somebody famous on a raft' : 'a ghost ship under a golden flag', weight: 0, open: () => meetLegend(id) };
  seaArt['legend_' + id] = seaArt[LEGENDS[id].place === 'raft' ? 'castaway' : 'ghost'];
}

// ---------- Kein Zufall: niemand stirbt, wird degradiert oder ausgeliefert ----------
tune('askToDemote', (handled, member) => {
  if (!member.legend) return handled;
  releaseKeys();
  ask({
    title: `Let ${member.name} go?`,
    text: `Legends never become lower tier members. ${member.name} leaves your ship, and you lose ${LEGENDS[member.legend].gift} until you meet again. ${LEGENDS[member.legend].she ? 'She' : 'He'} stays a friend: look for ${pronoun(member.legend).them} on an island after a while.${member.weapon ? ` You keep ${member.weapon.name}.` : ''}`,
    buttons: [{ label: 'Yes, let them go', action: () => partFrom(member) }, { label: 'No, stay together' }],
  });
  return true;
});
function sendAhead(member, back) {
  dropWeapon(member);
  delete member.lesson;
  Object.assign(game.legends[member.legend], { state: 'away', friend: true, back, person: member });
}
function partFrom(member) {
  game.crew.members = game.crew.members.filter(m => m !== member);
  sendAhead(member, randInt(...LEGEND_BACK_MS));
  showToast(`${member.name} waves goodbye.`);
  afterDeal();
}
tune('mayBoard', (may, member) => may && (!member.legend || legendsAboard() < LEGENDS_ABOARD));
// Beim Verlassen eines Meeres kommen Legenden zuerst an Bord. Für wen kein Platz ist, der wartet im nächsten Meer.
tune('leavingGuards', guards => guards.filter(member => {
  if (!member.legend) return true;
  if (!crewIsFull() && legendsAboard() < LEGENDS_ABOARD) game.crew.members.push(member);
  else sendAhead(member, 20e3);
  return false;
}));
tune('territoryWarning', text => myTerritories().some(i => i.own.guards.members.some(m => m.legend)) ? `${text} Legends without a place on your ship wait for you in the next sea.` : text);
// Die einzige Ausnahme ist angekündigt: wenn Veshna der einzige Doctor ist und keine 10 Potions da sind
tune('lossWarning', (text, place) => {
  const doctors = game.crew.members.filter(m => m.role === 'doctor');
  return !text && isDeadly(place) && rescueBy() === 'doctor' && doctors.every(m => m.legend) ? ` Lose and they take all your Berry, and ${doctors[0].name} dies to save you. A legend never comes back!` : text;
});
on('lose', ({ dead, view }) => {
  if (!dead?.legend) return;
  game.legends[dead.legend] = { state: 'dead', met: true, heard: true, beaten: 0, back: 0 };
  unsaved = true;
  view.append(element('p', 'death', `${LEGENDS[dead.legend].title} is gone for good.`));
});

// ---------- Fähigkeiten ----------
// Mirelle: einmal je Laden, island.swapped merkt es sich
tune('service', (content, service, island) => {
  if (service !== 'shop' || !legendAboard('mirelle')) return content;
  const deal = element('div', 'deal');
  deal.append(button(island.swapped ? 'Already done here' : island.shopWeapon ? 'Swap the weapon' : 'Refill the shelf', !island.swapped, () => {
    if (island.swapped) return;
    island.swapped = true;
    island.shopWeapon = randomWeapon(islandArea(island));
    playSound('card');
    afterDeal();
  }));
  return [...content, element('p', 'fresh', 'Mirelle Pocket knows what is under the counter:'), deal];
});
// Tansy: map.chain zählt, die wievielte Karte in Folge es ist
on('treasure', (map, extras) => {
  if (!legendAboard('tansy') || (map.chain || 0) >= 3 || game.maps.length >= MAPS_MAX) return;
  const next = makeMap();
  if (!next) return;
  next.chain = (map.chain || 0) + 1;
  game.maps.push(next);
  extras.push(`a map to the next X near ${next.from}, thanks to Tansy Quill`);
});
// Odile wirkt nur als Wache
const bellRings = () => myTerritories().some(i => i.own.guards.members.some(m => m.legend === 'odile'));
tune('earnsUnderAttack', earns => earns || bellRings());
tune('service', (content, service) => service === 'territory' && bellRings() ? [...content, element('p', 'fresh', 'Odile Crowe keeps the bell: your islands earn even under attack.')] : content);
// Fennick
tune('huntButtons', (buttons, ship) => legendAboard('fennick') ? [{ label: 'Fennick shows a wrong poster: free', action: () => {
  removeShip(ship);
  game.hunt = Math.round(game.hunt / 2);
  playSound('card');
  showToast('They sail off after somebody else. The next hunt will come sooner.');
  afterDeal();
} }, ...buttons] : buttons);
// Cassia
tune('certainOffer', (text, enemy, share) => share > 1 && legendAboard('cassia') && enemy.faction !== 'emperor' ? 'Masterful! Cassia Vorn lets you choose one who joins for certain:' : text);
// Ilsabet: enemy.read = schon einmal wiederholt, enemy.health = mit so viel fängt der Gegner wieder an, die Hälfte des Schadens hat er geheilt
on('retreat', ({ place, enemy, health }) => {
  if (enemy.health !== undefined || place.legend || place.hunter || enemy.read || !legendAboard('ilsabet')) return delete enemy.health;
  enemy.read = true;
  enemy.health = Math.round((health + 100) / 2);
  delete enemy.lostAtk;
});
tune('retreatText', (text, enemy) => enemy.health !== undefined ? ` Ilsabet Thorne set a bookmark: attack them again whenever you like, and they start with ${enemy.health} health. This works once.` : text);
on('lose', ({ enemy }) => { delete enemy.health; });
on('place', place => {
  const enemy = piratesAt(place);
  if (enemy?.health !== undefined) $('placeInfo').prepend(element('p', 'fresh', `Bookmark: in a round-by-round fight, they start with ${enemy.health} health.`));
});
// Alle Gaben im Kampf Runde für Runde
const PEMA_DISHES = {
  spirit: { label: 'Fire stew: 1 extra spirit', gifts: { spirit: 1 } },
  sharp: { label: 'Clear broth: lookout 10% sharper', gifts: { sharp: .1 } },
  snack: { label: 'Dumplings: 15 health when you first fall below half', gifts: { snack: 15 } },
};
let pemaDish = null, lastDish = 'spirit';
tune('fightStart', (start, place) => {
  pemaDish = null;
  if (!fighters().some(m => m.legend === 'pema')) return start;
  const order = [lastDish, ...Object.keys(PEMA_DISHES).filter(dish => dish !== lastDish)];
  return () => ask({ title: 'Dish of the Day', text: 'Pema Sundrop cooks before the fight. What shall it be?', mustChoose: true, buttons: order.map(dish => ({ label: PEMA_DISHES[dish].label, action: () => { pemaDish = lastDish = dish; start(); } })) });
});
tune('fight', (setup, place) => {
  const gifts = { ...setup.gifts }, enemy = piratesAt(place);
  for (const { legend } of fighters()) if (legend) Object.assign(gifts, LEGENDS[legend].fight);
  if (gifts.heavy && !(place.crew && place.level < game.shipLevel)) delete gifts.heavy;
  if (pemaDish) Object.assign(gifts, PEMA_DISHES[pemaDish].gifts);
  return { ...setup, gifts, foeHealth: enemy.health ?? 100 };
});
const FIGHT_NOTES = {
  unsinkable: 'Barnaby Rusk refuses to sink: you hold on with 1 health!', rhythm: 'Three-Beat! Hachiro Namida drums up 2 spirit.', heavy: 'Bram Okoro does not move an inch: only a draw.',
  stillness: 'Raizen Akatori turns the draw into a clash you won!', poisoned: 'Veshna Moor poisons their water.', poison: `The poison takes ${POISON} health.`,
  sender: 'Tatsuo Ganseki throws some of it back!', snack: 'Pema Sundrop serves dumplings: +15 health.',
};
tune('fightNotes', (lines, notes) => [...lines, ...notes.map(id => FIGHT_NOTES[id])]);
tune('laterText', () => 'Shiori Vale already sees the round after');
tune('fightFoot', (parts, fight, playing, rewind) => {
  if (!fight.gifts.rewind) return parts;
  const b = button('Once More', playing && canRewind(fight), rewind);
  b.title = 'Sazan Yoruno undoes the last round, once per fight. You keep the knowledge of what they did.';
  return [...parts, b];
});

// ---------- Inselfenster und Crew-Fenster ----------
on('place', place => {
  if (place.legend && place.crew) {
    $('placeLabel').textContent = 'Ship of a legend';
    $('placeInfo').prepend(legendCard(place.legend, placeUnderShip() === place && !canBattle(place)));
  }
  if (place.crew || place.enemy) return;
  const docked = placeUnderShip() === place, parts = legendsOn(place).filter(id => docked || game.legends[id].heard).map(id => legendCard(id, docked));
  const r = place.rumour && game.legends[place.rumour];
  if (r?.state === 'here' && !r.met) parts.push(element('p', 'fresh', `Rumour: ${LEGENDS[place.rumour].title} was seen ${legendPlace(place.rumour)}.`));
  $('placeInfo').prepend(...parts);
});
function legendCard(id, talk) {
  const r = game.legends[id], card = element('div', 'legendCard'), text = element('div');
  if (r.met) text.append(element('b', '', LEGENDS[id].name));
  text.append(element('div', 'legendTitle', LEGENDS[id].title), element('div', 'label', r.met ? LEGENDS[id].line : 'Somebody famous is here.'));
  card.append(r.met ? portrait(meetingPerson(id)) : legendShadow(id), text);
  if (talk) card.append(button('Talk', true, () => meetLegend(id)));
  return card;
}
tune('personName', (cell, { legend }) => {
  if (!legend) return cell;
  const tag = element('div', 'legendTitle', LEGENDS[legend].title);
  tag.title = `${LEGENDS[legend].gift}: ${LEGENDS[legend].text}`;
  cell.querySelector('.role').before(tag);
  return cell;
});
const legendBox = element('div', 'legendBox');
$('rooms').before(legendBox);
on('crewWindow', () => {
  const met = LEGEND_IDS.filter(id => game.legends[id].met).length, deal = element('div', 'deal');
  deal.append(button(`Album: ${met} of ${LEGEND_IDS.length} met`, true, showAlbum));
  legendBox.replaceChildren(element('div', 'label', `Legends aboard: ${legendsAboard()} of ${LEGENDS_ABOARD}`), ...game.crew.members.filter(m => m.legend).map(m => giftLine(m.legend, true)), deal);
  game.crew.members.forEach((member, n) => { if (member.legend) $('crewMembers').children[n].querySelector('.demote').textContent = 'Let go'; });
});

// ---------- Album ----------
const LEGEND_SEA_NAMES = ['The four oceans', 'Grand Line', 'New World'];
function legendState(id) {
  const r = game.legends[id], { she } = LEGENDS[id];
  if (r.state === 'crew') return legendAboard(id) ? 'In your crew' : 'Guards one of your islands';
  if (r.state === 'dead') return she ? 'Gave her life for you' : 'Gave his life for you';
  if (!r.met) return r.state === 'here' && r.heard ? `Seen ${legendPlace(id)}` : LEGENDS[id].hint;
  if (r.state === 'here') return `Now ${legendPlace(id)}`;
  return LEGENDS[id].place === 'prisoner' && !r.friend ? 'Caught by the marines again. Beat their ships.' : 'Away for now, but sure to turn up again.';
}
function showAlbum() {
  releaseKeys();
  const book = element('div', 'album'), area = Math.max(0, legendArea());
  LEGEND_SEA_NAMES.forEach((sea, n) => {
    const grid = element('div', 'albumGrid');
    grid.append(...LEGEND_IDS.filter(id => LEGENDS[id].sea === n).map(id => {
      const r = game.legends[id], b = button('', true, () => showLegend(id)), missed = !r.met && n < area;
      b.className = `albumCard ${r.met ? 'met' : ''} ${r.state}`;
      b.append(r.met ? portrait({ name: LEGENDS[id].name }) : legendShadow(id), element('b', '', r.met ? LEGENDS[id].name : r.heard ? LEGENDS[id].title : '???'),
        element('span', '', r.met ? { crew: 'Yours', dead: 'Lost', here: 'Near', away: 'Met' }[r.state] : missed ? 'Missed, for now' : r.heard ? 'Rumour' : 'Unknown'));
      return b;
    }));
    book.append(element('h3', '', sea), grid);
  });
  const met = LEGEND_IDS.filter(id => game.legends[id].met).length, mine = LEGEND_IDS.filter(id => game.legends[id].state === 'crew').length;
  ask({ title: 'Album of legends', text: `Met: ${met} of ${LEGEND_IDS.length}. Yours: ${mine}. Click somebody to learn more.`, content: book, buttons: [{ label: 'Close' }] });
}
function showLegend(id) {
  const r = game.legends[id], view = element('div', 'legendMeet'), facts = element('div', 'legendFacts');
  if (r.met) view.append(legendPoster(id));
  else { const box = element('div', 'albumShadow'); box.append(legendShadow(id)); view.append(box); }
  facts.append(element('p', r.state === 'dead' ? 'warning' : 'fresh', legendState(id)));
  if (!r.met && LEGENDS[id].sea < legendArea()) facts.append(element('p', '', 'You missed this one, but legends travel. They turn up again in later seas, and stronger.'));
  if (r.met) facts.append(...(r.state === 'crew' || r.state === 'dead' ? [giftLine(id)] : legendAbout(id)));
  view.append(facts);
  ask({ title: r.met ? LEGENDS[id].name : r.heard ? LEGENDS[id].title : 'Unknown legend', content: view, buttons: [{ label: 'Back to the album', action: showAlbum }, { label: 'Close' }] });
}

// ---------- Karte: goldene Flagge mit Stern ----------
const legendFlag = [0, 1].map(wave => sprite(p => {
  p('#2a1a10', 0, 0, 3, 26); p('#d9b98a', 1, 1, 1, 24);
  p('#2a1a10', 3, 1 + wave, 18, 14); p('#ffd13c', 3, 2 + wave, 17, 12); p('#fff1a8', 3, 2 + wave, 17, 2); p('#d9952a', 3, 12 + wave, 17, 2);
  stamp(p, '#7a1f3d', 7, 4 + wave, ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.']);
}, 22, 28));
const legendSpots = () => LEGEND_IDS.flatMap(id => { const spot = game.legends[id].state === 'here' && (legendShip(id) || legendIsland(id)); return spot && inMySea(spot) ? [[id, spot]] : []; });
on('drawMap', (g, camX, camY, now) => {
  const wave = Math.floor(now / 320) % 2, hop = Math.round(Math.sin(now / 500) * 1.5);
  for (const [, spot] of legendSpots()) {
    const [tx, ty] = spot.crew ? [spot.x + SHIPS[spot.level].w / 2 - .5, spot.y] : islandTiles(spot)[0], x = Math.round(tx * TILE - camX) + 4, y = ty * TILE - camY - (spot.crew ? 48 : 34) + hop;
    if (x > -40 && y > -40 && x < canvas.width && y < canvas.height + 40) g.drawImage(legendFlag[wave], x, y);
  }
  for (const s of game.sightings) if (s.kind.startsWith('legend_')) g.drawImage(legendFlag[wave], s.x * TILE - camX + 8, s.y * TILE - camY - 24 + hop);
});
on('drawMini', (g, now) => {
  if (now % 1200 > 950) return;
  for (const [id, spot] of legendSpots()) {
    if (!game.legends[id].heard) continue;
    g.fillStyle = '#3a1016'; g.fillRect(spot.x - 3, spot.y - 3, 9, 9);
    g.fillStyle = '#ffd13c'; g.fillRect(spot.x - 2, spot.y - 2, 7, 7);
    g.fillStyle = '#7a1f3d'; g.fillRect(spot.x + 1, spot.y - 1, 1, 5); g.fillRect(spot.x - 1, spot.y + 1, 5, 1);
  }
});

// ---------- Gesichter ----------
// Eigene, feinere Porträts (32 x 36) mit festem Aussehen: hair [dunkel, hell], cut = Frisur, top = Kopfbedeckung, more = Besonderheiten
const LEGEND_LOOKS = {
  mirelle: { skin: 4, hair: ['#c8558c', '#f59ac4'], cut: 'long', top: 'bandana', more: ['earring', 'smile'], cloth: ['#2f5a58', '#4f8a80'], eyes: '#2f7a4a', sky: '#e8c9a0' },
  barnaby: { skin: 1, hair: ['#cfd6de', '#ffffff'], cut: 'short', more: ['beard', 'patch'], cloth: ['#2c4a7a', '#4a70a8'], eyes: '#2a5a9a', sky: '#9cc8dc' },
  tansy: { skin: 0, hair: ['#2f8a5a', '#62c48c'], cut: 'long', more: ['glasses', 'smile'], cloth: ['#a8733c', '#d29a5a'], eyes: '#5a3820', sky: '#d7dfc4' },
  hachiro: { skin: 2, hair: ['#d9601a', '#ffa04a'], cut: 'spikes', more: ['paint'], cloth: ['#7a1f24', '#a83a34'], eyes: '#241a28', sky: '#f0c08a' },
  odile: { skin: 4, hair: ['#1f1a28', '#3c3448'], cut: 'long', top: 'hood', more: ['scar'], cloth: ['#28304a', '#46527a'], eyes: '#5a6a8a', sky: '#8a9ab0' },
  shiori: { skin: 4, hair: ['#c4cede', '#ffffff'], cut: 'long', more: ['blank'], cloth: ['#4a3a78', '#7462aa'], eyes: '#dfeaf6', sky: '#b9b4dc' },
  bram: { skin: 3, hair: ['#1c161c', '#3a2e34'], cut: 'short', top: 'helmet', more: ['beard'], cloth: ['#b06a1c', '#dc9438'], eyes: '#241a28', sky: '#c9b48a' },
  fennick: { skin: 0, hair: ['#a8301c', '#e25a34'], cut: 'spikes', top: 'fox', cloth: ['#e8dcc4', '#ffffff'], eyes: '#c07a10', sky: '#e8b8a0' },
  veshna: { skin: 1, hair: ['#5e3494', '#9466cc'], cut: 'long', top: 'doctor', more: ['mask'], cloth: ['#dfe5ec', '#ffffff'], eyes: '#5a8a2a', sky: '#b4d8b0' },
  tatsuo: { skin: 2, hair: ['#2b2430', '#51435c'], cut: 'topknot', more: ['scar', 'collar', 'brows'], cloth: ['#4a4a40', '#6c6c5c'], eyes: '#7a3a1c', sky: '#a8a090' },
  ilsabet: { skin: 0, hair: ['#d0a030', '#ffdc78'], cut: 'long', top: 'fedora', more: ['monocle'], cloth: ['#3c5a3c', '#5c845c'], eyes: '#2a5a9a', sky: '#d9c79a' },
  pema: { skin: 1, hair: ['#d6d9e0', '#ffffff'], cut: 'bun', top: 'cook', more: ['wrinkles', 'smile'], cloth: ['#dfe5ec', '#ffffff'], eyes: '#5a3820', sky: '#f2cc8a' },
  raizen: { skin: 1, hair: ['#1c181e', '#3c3440'], cut: 'tail', top: 'straw', more: ['goatee'], cloth: ['#26364a', '#40587a'], eyes: '#241a28', sky: '#d88a72' },
  cassia: { skin: 4, hair: ['#6a3aa8', '#a878e0'], cut: 'long', top: 'tiara', more: ['smile'], cloth: ['#8a1c3a', '#c04462'], eyes: '#a3262e', sky: '#e8c04a' },
  sazan: { skin: 4, hair: ['#cbd4e2', '#ffffff'], cut: 'spikes', more: ['twocolor', 'brows'], cloth: ['#1e2438', '#3c486c'], eyes: '#2a7ac8', sky: '#8fc8c0' },
};
function drawLegend({ skin, hair: [hair, light], cut, top, more = [], cloth: [cloth, bright], eyes, sky }) {
  const O = OUTLINE, [face, dark] = SKINS[skin], has = name => more.includes(name);
  return sprite(p => {
    // gefüllte Form aus Zeilen: [x, y, Breite, Höhe], mit Umriss
    const shape = (color, rows) => { for (const [x, y, w, h = 1] of rows) p(O, x - 1, y - 1, w + 2, h + 2); for (const [x, y, w, h = 1] of rows) p(color, x, y, w, h); };
    const deep = top === 'hood';
    if (deep) shape(cloth, [[8, 3, 16, 2], [6, 5, 20, 3], [5, 8, 22, 20]]);
    if (cut === 'long' && !deep) { shape(hair, [[7, 8, 18, 4], [5, 11, 22, 19]]); p(light, 6, 12, 1, 16); p(light, 25, 14, 1, 12); }
    if (cut === 'tail') { shape(hair, [[23, 10, 4, 4], [25, 13, 4, 14], [24, 26, 3, 4]]); p(light, 27, 14, 1, 11); }
    if (cut === 'topknot') { shape(hair, [[13, 0, 6, 5], [14, 4, 4, 4]]); p(light, 14, 1, 2, 3); p('#d23b30', 13, 5, 6, 1); }
    if (cut === 'bun' && top !== 'cook') shape(hair, [[12, 0, 8, 6]]);
    // Schultern
    shape(cloth, [[9, 27, 14, 2], [5, 29, 22, 2], [3, 31, 26, 5]]);
    p(bright, 5, 29, 4, 1); p(bright, 3, 31, 3, 2); p(dark, 12, 26, 8, 3); p(O, 15, 31, 1, 5); p(bright, 11, 29, 3); p(bright, 18, 29, 3);
    // Kopf
    shape(face, [[9, 8, 14, 16], [8, 11, 16, 11], [7, 16, 18, 4], [11, 24, 10, 1]]);
    p(dark, 22, 10, 1, 13); p(dark, 23, 12, 1, 9); p(dark, 11, 24, 10); p(dark, 10, 23, 2); p(dark, 7, 18, 1, 2); p(dark, 24, 17, 1, 3);
    // Augen, Brauen, Nase, Mund
    for (const [x, side] of [[10, 0], [18, 1]]) {
      const iris = has('twocolor') && side ? '#d89a1c' : eyes;
      p(O, x, 14, 5); p('#ffffff', x, 15, 5, 3);
      if (has('blank')) { p('#d5e2f2', x + 1, 15, 3, 3); p('#aebfd8', x + 1, 17, 3); } else { p(iris, x + 1 + (side ? 0 : 1), 15, 2, 3); p('#0e0a12', x + (side ? 1 : 2), 16, 1, 1); p('#ffffff', x + 1 + (side ? 0 : 1), 15); }
      p(hair, x, has('brows') ? 11 : 12, 5, has('brows') ? 2 : 1);
    }
    p(dark, 15, 18, 2, 2); p(dark, 14, 19);
    p('#8a3a34', 13, 22, 6); if (has('smile')) { p('#8a3a34', 12, 21); p('#8a3a34', 19, 21); p('#f0a890', 9, 19, 2); p('#f0a890', 21, 19, 2); }
    if (has('wrinkles')) { p(dark, 9, 19, 2); p(dark, 21, 19, 2); p(dark, 12, 20, 1, 2); p(dark, 19, 20, 1, 2); p(dark, 12, 10, 8); }
    if (has('beard')) { shape(hair, [[9, 20, 14, 4], [10, 24, 12, 3], [12, 27, 8, 2]]); p(face, 12, 19, 8, 1); p(light, 11, 21, 3, 4); p(light, 17, 22, 2, 5); p('#8a3a34', 14, 22, 4); p(hair, 11, 20, 10); }
    if (has('goatee')) { p(hair, 11, 21, 10); p(hair, 13, 24, 6, 3); p(hair, 14, 27, 4, 2); p(light, 14, 24, 1, 3); }
    if (has('scar')) { p('#b04a40', 20, 10, 1, 4); p('#b04a40', 21, 14, 1, 5); p('#e08a78', 19, 10, 1, 3); }
    if (has('paint')) { p('#ffffff', 8, 19, 4, 1); p('#d8261c', 8, 20, 4, 2); p('#ffffff', 20, 19, 4, 1); p('#d8261c', 20, 20, 4, 2); p('#d8261c', 15, 8, 2, 6); }
    // Haare vorne
    shape(hair, [[10, 4, 12, 3], [8, 6, 16, 3]]); p(hair, 7, 9, 3, 5); p(hair, 22, 9, 3, 5); p(light, 11, 5, 6, 1); p(light, 9, 7, 4, 1);
    if (cut === 'long') { p(hair, 9, 9, 7, 2); p(hair, 9, 11, 3); p(light, 10, 8, 4); p(hair, 7, 13, 2, 9); p(hair, 23, 13, 2, 9); }
    if (cut === 'spikes' && top !== 'hood') { for (const [x, y, h] of [[6, 4, 6], [10, 1, 6], [15, 0, 6], [20, 1, 6], [24, 4, 6]]) { p(O, x - 1, y, 4, h); p(hair, x, y + 1, 2, h); p(light, x, y + 1, 1, h - 2); } p(hair, 8, 7, 16, 3); for (const x of [9, 13, 17, 21]) p(hair, x, 10, 2, 2); }
    // Kopfbedeckungen
    if (top === 'bandana') { shape('#d23b30', [[9, 3, 14, 3], [7, 6, 18, 4], [25, 9, 4, 2], [27, 11, 2, 4]]); p('#f06a5a', 10, 4, 7, 1); for (const [x, y] of [[11, 7], [16, 5], [20, 8]]) p('#ffe0d8', x, y, 2, 2); }
    if (deep) { p(cloth, 7, 5, 18, 3); p(cloth, 6, 8, 3, 18); p(cloth, 23, 8, 3, 18); p(bright, 8, 5, 8, 1); p(bright, 6, 9, 1, 12); p(hair, 9, 8, 14, 3); p(hair, 9, 11, 2, 9); p(hair, 21, 11, 2, 5); p('#ffd13c', 15, 30, 2, 3); }
    if (top === 'helmet') { shape('#f0b820', [[11, 0, 10, 2], [8, 2, 16, 3], [7, 5, 18, 3], [5, 8, 22, 2]]); p('#ffe680', 10, 2, 5, 2); p('#ffeea0', 15, 0, 2, 8); p('#c08a10', 5, 9, 22); }
    if (top === 'doctor') { shape('#ffffff', [[9, 1, 14, 5], [8, 5, 16, 4]]); p('#cdd8e4', 8, 8, 16); p('#e03434', 15, 2, 2, 5); p('#e03434', 13, 3, 6, 2); }
    if (top === 'fedora') { shape('#9a6a3a', [[10, 0, 12, 7], [3, 7, 26, 2]]); p('#bd8a52', 11, 1, 4, 3); p('#4a2c17', 10, 5, 12, 2); p('#d8322a', 20, 1, 2, 5); }
    if (top === 'cook') { shape('#ffffff', [[7, 0, 18, 5], [10, 4, 12, 5]]); p('#d8dde4', 12, 1, 1, 6); p('#d8dde4', 18, 1, 1, 6); p('#c4ccd6', 10, 8, 12); p(hair, 7, 9, 3, 6); p(hair, 22, 9, 3, 6); }
    if (top === 'straw') { shape('#d9a63a', [[11, 0, 10, 2], [7, 2, 18, 3], [1, 5, 30, 4]]); p('#f6d678', 9, 2, 6, 1); for (let x = 2; x < 30; x += 4) p('#a8741c', x, 6 + x % 3, 2, 1); p('#7a5216', 1, 8, 30); p('rgba(20, 10, 20, .28)', 8, 10, 16, 3); }
    if (top === 'tiara') { p(O, 8, 6, 16, 3); p('#ffd13c', 9, 7, 14, 1); for (const [x, h] of [[10, 2], [15, 5], [21, 2]]) { p(O, x - 1, 6 - h, 4, h + 1); p('#ffe680', x, 7 - h, 2, h); } p('#e0305a', 15, 4, 2, 2); p('#4ad0ff', 10, 6, 1, 1); p('#4ad0ff', 22, 6, 1, 1); }
    if (top === 'fox') {                     // Papiermaske, halb zur Seite geschoben
      for (const x of [6, 19]) { p(O, x, 0, 8, 8); p('#ffffff', x + 1, 1, 6, 7); p('#e2502c', x + 2, 2, 3, 4); }
      shape('#ffffff', [[6, 6, 20, 9], [8, 15, 13, 3], [11, 18, 8, 2]]); p('#e2502c', 6, 7, 2, 5); p('#e2502c', 24, 7, 2, 5); p('#e2502c', 15, 6, 2, 5);
      p(O, 9, 11, 5, 2); p(O, 18, 11, 5, 2); p(O, 8, 10); p(O, 23, 10); p(O, 14, 17, 3, 2); p('#d8ccc0', 20, 15, 3, 1);
    }
    if (has('mask')) { shape('#e8f0ee', [[8, 18, 16, 6], [11, 24, 10, 1]]); p('#b4c8c4', 9, 20, 14); p('#b4c8c4', 9, 22, 14); p('#e8f0ee', 7, 17, 1, 2); }
    if (has('patch')) { p(O, 7, 10, 18, 1); p(O, 17, 11, 1, 2); p(O, 17, 13, 7, 5); p(O, 18, 18, 5, 1); p('#3c3448', 18, 14, 2, 1); }
    if (has('glasses')) for (const x of [9, 17]) { p('#c08a2c', x, 13, 7); p('#c08a2c', x, 18, 7); p('#c08a2c', x, 13, 1, 6); p('#c08a2c', x + 6, 13, 1, 6); p('rgba(220, 244, 255, .35)', x + 1, 14, 5, 4); }
    if (has('monocle')) { p('#ffd13c', 17, 13, 7); p('#ffd13c', 17, 19, 7); p('#ffd13c', 16, 14, 1, 5); p('#ffd13c', 24, 14, 1, 5); p('rgba(220, 244, 255, .4)', 17, 14, 7, 5); for (let y = 20; y < 30; y += 2) p('#ffd13c', 24, y); }
    if (has('earring')) { p('#ffd13c', 6, 20, 2, 1); p('#ffd13c', 5, 21, 1, 3); p('#ffd13c', 8, 21, 1, 3); p('#ffd13c', 6, 24, 2, 1); }
    if (has('collar')) { shape('#8c98a8', [[9, 26, 14, 3]]); p('#d8e2ec', 10, 26, 8, 1); for (const [x, y] of [[8, 30], [6, 33], [23, 30], [25, 33]]) { p(O, x - 1, y - 1, 4, 4); p('#aab6c4', x, y, 2, 2); } }
  }, 32, 36);
}
const legendArts = new Map();
function legendArt(id) {
  if (!legendArts.has(id)) legendArts.set(id, drawLegend(LEGEND_LOOKS[id]));
  return legendArts.get(id);
}
tune('portraitArt', (art, name) => { const id = LEGEND_IDS.find(id => LEGENDS[id].name === name); return id ? legendArt(id) : art; });
function legendShadow(id) {
  const shadow = copyCanvas(legendArt(id), 'portrait shadow'), g = shadow.getContext('2d');
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#0b1626';
  g.fillRect(0, 0, 32, 36);
  return shadow;
}
