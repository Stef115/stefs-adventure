// ---------- Legenden: 15 feste Persönlichkeiten mit eigenem Gesicht, Steckbrief und einer Fähigkeit, die sonst niemand hat ----------
// game.legends[id] = { state, met, heard, beaten, back, person, at?, friend?, lostAtk?, seen? }
//   state: 'away' gerade nirgends · 'here' irgendwo in diesem Meer zu treffen · 'crew' an Bord, in einer Division oder in der eigenen Stadt · 'dead' für immer verloren
//   back: Spielzeit in ms, bis sie wieder auftauchen darf · person: solange sie nicht zur Crew gehört, trägt legend = id
//   at: ihre Insel [x, y]. Captains stehen stattdessen als ship.legend = id in game.ships, Treibende als Sichtung 'legend_<id>' in game.sightings.
//   friend: war schon einmal an Bord und kommt ohne Bedingung zurück · seen: in diesem Auftritt schon angesprochen
// game.legendSea: Meer, in dem sie gerade verteilt sind · game.rumourLuck: neue Inseln seit dem letzten Gerücht
// Ein neues Gesicht braucht nur einen Eintrag in LEGENDS und in LEGEND_LOOKS.
//   sea: ab diesem Gebiet, in späteren taucht sie auch noch auf · place: wo man sie trifft, siehe LEGEND_SPOTS
//   atk ohne Haki, Frucht und Waffe · grit: im Kampf ist sie nie schwächer als dieser Anteil der eigenen Crew · mates: Leute auf ihrem Schiff
//   joins: Bedingungen aus LEGEND_TERMS · gift: Fähigkeit im Kampf, siehe playRound (js/tactics.js). Alles andere hängt sich unten mit tune und on ein.
const LEGENDS_ABOARD = 5;            // mehr passen nicht zusammen auf ein Schiff, weitere können in einer Division dienen
const LEGEND_SEAS = ['ocean', 'grand', 'newWorld'];
const LEGEND_MIN_ATK = [0, 70, 150]; // wer erst in einem späteren Meer auftaucht, hat mindestens so viel eigene ATK
const LEGEND_BACK_MS = [150e3, 240e3], LEGEND_RETRY_MS = 6e3, LEGEND_LIFE_MS = 120e3;
const LEGEND_GROWTH = 1.1;           // nach jeder Niederlage kommt sie stärker wieder
const LEGEND_TOLL = .2;              // so viel Berry kostet eine Niederlage gegen sie, das Spiel ist danach nie vorbei
const LEGEND_LOOT = { ocean: 2e6, grand: 12e6, newWorld: 40e6 };
const RUMOUR_CHANCE = .35, RUMOUR_SURE = 3;
const FREE_WINS = 3;                 // so oft muss man jemanden besiegen, dem sonst der Rang zu niedrig ist

const LEGENDS = {
  mirelle: { name: 'Mirelle Pocket', title: 'The Honest Thief', line: 'She always leaves a receipt.', she: true, sea: 0, place: 'shop', atk: 45, weapon: { name: 'Flintlock Pistol', atk: 15 }, grit: .65, joins: { beat: 2 },
    gift: 'Under the Counter', text: 'Once per shop, she swaps the weapon on offer or refills an empty shelf.', hint: 'Hangs around shops in the four oceans.' },
  barnaby: { name: 'Barnaby Rusk', title: 'The Unsinkable', line: 'Nine shipwrecks. Zero funerals.', sea: 0, place: 'raft', atk: 52, weapon: { name: 'Harpoon', atk: 18 }, joins: { ship: 1 },
    gift: 'Not Today', text: 'Once per round-by-round fight, a blow that would sink you leaves you at 1 health, if you had at least 20.', fight: { unsinkable: true }, hint: 'Lost his ship again. Watch out for rafts.' },
  tansy: { name: 'Tansy Quill', title: 'The Mapmaker', line: 'Knows where you buried it.', she: true, sea: 0, place: 'island', from: 10, atk: 40, joins: { maps: 1 },
    gift: 'The Next X', text: 'Each treasure you dive for hides another map, up to three in a row.', hint: 'Only talks to sailors who have visited 10 islands.' },
  hachiro: { name: 'Hachiro Namida', title: 'The War Drum', line: 'You hear him before you lose.', sea: 0, place: 'ship', level: 1, mates: 3, atk: 50, haki: ['armament'], grit: .7, joins: { beat: 2 },
    gift: 'Three-Beat', text: 'A basic move that differs from your last one hits 30% harder. Three different ones in a row give 2 spirit.', fight: { rhythm: true }, hint: 'A captain in the four oceans. Listen for the drums.' },
  odile: { name: 'Odile Crowe', title: 'The Quiet Bell', line: 'Left the marines without a word.', she: true, sea: 0, place: 'base', atk: 60, weapon: { name: 'Iron Sword', atk: 15 }, joins: { islands: 3 },
    gift: 'Watch Bell', text: 'While she serves in a Division, your islands keep earning even under attack, wherever it sails.', hint: 'Take a marine base, or rule four islands, and she will find you.' },
  shiori: { name: 'Shiori Vale', title: 'Two Moves Ahead', line: 'She has already read this poster.', she: true, sea: 1, place: 'island', from: 5, atk: 75, haki: ['observation'], grit: .7, joins: { rank: 3 },
    gift: 'Second Sight', text: 'Your lookout also reports the round after this one.', fight: { foresight: true }, hint: 'Waits on the Grand Line, after your fifth island there.' },
  bram: { name: 'Bram Okoro', title: 'The Walking Anvil', line: 'Do not park next to him.', sea: 1, place: 'ship', level: 2, mates: 8, atk: 100, role: 'shipwright', haki: ['armament'], weapon: { name: 'War Hammer', atk: 50 }, grit: .75, joins: { beat: 2, ship: 2 },
    gift: 'Right of Way', text: 'Against a smaller ship, a lost boarding clash counts as a draw.', fight: { heavy: true }, hint: 'His Galleon blocks the way on the Grand Line.' },
  fennick: { name: 'Fennick Loa', title: 'The Paper Fox', line: 'This may not be his face.', sea: 1, place: 'prisoner', atk: 80, fruit: 'paramecia', grit: .7, joins: { rank: 3 },
    gift: 'Wrong Poster', text: 'You can send marine hunters away for free, but the next ones come twice as fast.', hint: 'Sits in chains on a marine ship. Beat them on the Grand Line, hunters first.' },
  veshna: { name: 'Veshna Moor', title: 'The Bitter Cure', line: 'First dose free.', she: true, sea: 1, place: 'raft', atk: 70, role: 'doctor', haki: ['observation'], joins: { potions: 10 },
    gift: 'Slow Poison', text: `Win a clash with cover or brace for a huge attack, and the enemy loses ${POISON} health in each of the next three rounds.`, fight: { poison: true }, hint: 'Drifts on a raft somewhere on the Grand Line.' },
  tatsuo: { name: 'Tatsuo Ganseki', title: 'The Chained Giant', line: 'The chains are a courtesy.', sea: 1, place: 'base', atk: 110, haki: ['armament'], fruit: 'zoan', grit: .75, joins: { beat: 2 },
    gift: 'Return to Sender', text: 'Take cover against a huge attack, and he throws up to 15 damage back.', fight: { sender: true }, hint: 'Locked up in a marine base on the Grand Line. Owning four islands also gets you his attention.' },
  ilsabet: { name: 'Ilsabet Thorne', title: 'The Second Reader', line: 'Never loses the same fight twice.', she: true, sea: 2, place: 'stone', atk: 150, role: 'archaeologist', haki: ['observation'], weapon: { name: 'Dragon Bow', atk: 120 }, joins: { reds: 2 },
    gift: 'Bookmark', text: 'Once per enemy, you can fight again right after a retreat, and they only recover half of the damage you did.', hint: 'Comes to study any Poneglyph on your islands in the New World.' },
  pema: { name: 'Pema Sundrop', title: 'The Last Supper', line: 'Nobody leaves hungry. Few leave.', she: true, sea: 2, place: 'own', atk: 170, role: 'cook', haki: ['armament'], grit: .8, joins: { islands: 5, rank: 5 },
    gift: 'Dish of the Day', text: 'Before a round-by-round fight, choose 1 extra spirit, a 10% sharper lookout, or 15 health when you first fall below half.', hint: 'Opens her kitchen on one of your islands in the New World.' },
  raizen: { name: 'Raizen Akatori', title: 'The Patient Blade', line: 'He is waiting for you to blink.', sea: 2, place: 'ship', level: 1, mates: 0, atk: 220, haki: ['armament', 'observation'], weapon: { name: 'Last Word', atk: 240, rare: true }, grit: .85, joins: { beat: 3 },
    gift: 'Stillness', text: 'The first draw in a round-by-round fight counts as a clash you won, and so does every second one after it.', fight: { stillness: true }, hint: 'Sails the New World all alone, and nobody stops him.' },
  cassia: { name: 'Cassia Vorn', title: 'The Kingmaker', line: 'Four thrones. Her choice.', she: true, sea: 2, place: 'throne', atk: 160, haki: ['armament', 'observation', 'conqueror'], grit: .85, joins: { rank: 6 },
    gift: 'Chosen', text: 'After a masterful victory over pirates, pick one of them who joins for certain. Not Emperors or legends.', hint: 'Appears where an Emperor has fallen.' },
  sazan: { name: 'Sazan Yoruno', title: 'The Man from Yesterday', line: 'Wanted since next Tuesday.', sea: 2, place: 'ghost', level: 1, mates: 0, atk: 180, haki: ['observation'], fruit: 'paramecia', grit: .52, joins: { masterful: 2 },
    gift: 'Once More', text: 'Once per round-by-round fight, undo the last round and learn what they were up to.', fight: { rewind: true }, hint: 'Look for a ghost ship in the New World.' },
};
const LEGEND_IDS = Object.keys(LEGENDS);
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
const crewAndDivisions = ownPeople;
on('game', g => {
  g.legends ??= {};
  g.legendSea ??= null;
  g.rumourLuck ??= 0;
  for (const id of LEGEND_IDS) g.legends[id] ??= { state: 'away', met: false, heard: false, beaten: 0, back: afloat(id) ? randInt(60e3, 180e3) : 0, person: newLegendPerson(id) };
});
saveChecks.push((g, { num, list, text, person }) => {
  const isLegend = id => Object.hasOwn(LEGENDS, id), members = crewAndDivisions(g).filter(m => m.legend !== undefined);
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
  rank: (n, id, r) => [Math.max(game.rank, rankFor(captainBounty())) >= n || r.beaten >= FREE_WINS,
    `Be ${rankTitle(n)}, with a bounty of ${plainNumber(RANKS[n].from)} (yours: ${plainNumber(captainBounty())}), or beat ${pronoun(id).them} ${FREE_WINS} times (${Math.min(FREE_WINS, r.beaten)} of ${FREE_WINS})`],
};
const legendTerms = id => game.legends[id].friend ? [] : Object.entries(LEGENDS[id].joins).map(([term, n]) => LEGEND_TERMS[term](n, id, game.legends[id]));
const termsMet = id => legendTerms(id).every(([met]) => met);
const isDuelist = id => { const { joins } = LEGENDS[id]; return !!(joins.beat || joins.masterful || joins.rank); };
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
const boardingProblem = () => legendsAboard() >= LEGENDS_ABOARD ? `${LEGENDS_ABOARD} legends are aboard, and no ship holds more. Send one to a Division or let one go first.` : crewIsFull() ? 'Your crew is full. Make room first.' : '';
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
  reopenFight = () => meetLegend(id);
  noteMeeting(id);
  playSound(first ? 'legendMet' : 'spot');
  const foe = duel ? legendFoe(id) : null, who = pronoun(id), board = element('div', 'versus'), facts = element('div', 'legendFacts');
  facts.append(...legendAbout(id));
  if (duel && can) board.append(versusSides(crewAtk(), sumAtk(foe.crew), { name: place === 'ship' ? 'Their crew' : LEGENDS[id].name }), versusOdds(battleChance(foe)),
    versusStakes({ berry: foe.berry, texts: [`${LEGENDS[id].name} respects you more.`] }, battleChance(foe) === 1 ? SAFE_STAKE : tollStake(LEGEND_TOLL)), ...threatBox(foe));
  if (duel && !can) facts.append(element('p', 'warning', `${LEGENDS[id].name} beat you. ${rematchText(ship || r)}`));
  if (ready && problem) facts.append(element('p', 'warning', problem));
  const view = element('div', 'legendMeet'), join = { label: r.friend ? 'Welcome back!' : 'Welcome aboard!', action: () => joinLegend(id) };
  view.append(legendPoster(id), facts, ...(board.firstChild ? [board] : []));
  const leave = { label: ship ? 'Sail away' : place === 'prisoner' || afloat(id) ? 'Let them go' : 'Not now', action: () => { if (!ship && !r.at) hideLegend(id); afterDeal(); } };
  ask({
    title: first ? `You have met a legend!` : `${LEGENDS[id].name}, ${LEGENDS[id].title}`, content: view, mustChoose: true,
    text: { ship: 'A ship under a golden flag blocks your way.', raft: 'Somebody on a raft waves at you as if you were late.', ghost: 'A pale ship drifts out of the fog. Its captain is very much alive.', prisoner: 'You open the last cell on the marine ship.' }[r.friend || !first ? '' : place] || (ready ? `"I was hoping you would come."` : ''),
    buttons: [...(ready && !problem ? [join] : []), ...(ready && problem && (legendsAboard() < LEGENDS_ABOARD || game.divisions.some(canPost)) && game.crew.members.length > 1 ? [{ label: 'Make room', action: () => makeRoom(id) }] : []), ...(ready ? tuned('legendButtons', [], id) : []), ...(duel && can ? fightButtons(foe, 'Fight') : []), leave],
  });
}
function legendPoster(id) {
  const r = game.legends[id], person = r.state === 'crew' ? crewAndDivisions(game).find(m => m.legend === id) : r.state === 'dead' ? newLegendPerson(id) : meetingPerson(id);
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
// Platz schaffen, danach geht es mit der Begegnung weiter
function makeRoom(id) {
  const manager = crewManager(() => boardingProblem() ? redrawDialog(show) : meetLegend(id));
  function show() { ask({ title: `Make room for ${LEGENDS[id].name}`, content: manager(), mustChoose: true, buttons: [{ label: 'Back', action: () => meetLegend(id) }] }); }
  show();
}
// Ohne Platz an Bord direkt in eine Division
tune('legendButtons', (buttons, id) => [...enlistChoices(meetingPerson(id)).map(({ division }) => ({ label: `Join your ${divisionName(division)}`, action: () => sendLegend(id, division) })), ...buttons]);
function sendLegend(id, division) {
  if (!['here', 'away'].includes(game.legends[id].state) || !termsMet(id) || !canEnlist(division)) return;
  takeAboard(id, person => enlist(division, person));
  playSound('legendJoin');
  const view = element('div');
  view.append(legendPoster(id), giftLine(id));
  ask({ title: `${LEGENDS[id].name} joins your ${divisionName(division)}!`, content: view, buttons: [{ label: 'Welcome' }] });
}
// welcome: wohin sie geht, normalerweise an Bord
function takeAboard(id, welcome = person => game.crew.members.push(person)) {
  const r = game.legends[id], { person } = r, { maps, potions } = r.friend ? {} : LEGENDS[id].joins;
  if (maps) game.maps.shift();
  if (potions) game.potions -= potions;
  hideLegend(id);
  Object.assign(r, { state: 'crew', friend: true });
  delete r.person;
  delete r.lostAtk;
  welcome(person);
  emit('legend', { person, what: 'joined' });
  afterDeal();
}
function joinLegend(id) {
  const r = game.legends[id];
  if (!['here', 'away'].includes(r.state) || !termsMet(id) || boardingProblem()) return;
  takeAboard(id);
  playSound('legendJoin');
  const view = element('div');
  view.append(legendPoster(id), giftLine(id));
  if (id === 'odile') view.append(element('p', 'fresh', 'Send her to a Division, and it works.'));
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
    const lost = roundBerry(berryLost(game.berry * LEGEND_TOLL));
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
  playSound('legendWon');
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

// Wer die Seite im Kampf schließt, hat sich zurückgezogen. Ein Schiff findet js/tactics.js selbst, alle anderen stehen in keiner Liste.
on('leftFight', name => {
  const id = LEGEND_IDS.find(id => name === LEGENDS[id].name || name === `Crew of ${LEGENDS[id].name}`), r = game.legends[id], lost = Math.floor(game.berry * retreatCost());
  if (!r) return;
  r.lostAtk = fullCrewAtk();
  if (legendShip(id)) return;
  game.berry -= lost;
  if (!r.at) hideLegend(id);
  unsaved = true;
  updateHud();
  showToast(`You left in the middle of a fight, so it counts as a retreat.${lost ? ` It cost you ${formatBerry(lost)}.` : ''}`, 7000);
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
  if (!legendWaiting || $('dialog').open) return;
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
function partFrom(member) {
  game.crew.members = game.crew.members.filter(m => m !== member);
  dropWeapon(member);
  delete member.lesson;
  Object.assign(game.legends[member.legend], { state: 'away', friend: true, back: randInt(...LEGEND_BACK_MS), person: member });
  showToast(`${member.name} waves goodbye.`);
  afterDeal();
}
tune('mayBoard', (may, member) => may && (!member.legend || legendsAboard() < LEGENDS_ABOARD));
// Die einzige Ausnahme ist angekündigt: wenn Veshna der einzige Doctor ist und keine 10 Potions da sind
tune('lossWarning', (text, place) => {
  const doctors = game.crew.members.filter(m => m.role === 'doctor');
  return !text && isDeadly(place) && rescueBy() === 'doctor' && doctors.every(m => m.legend) ? ` Lose and they take ${berryAtRisk()}, and ${doctors[0].name} dies to save you. A legend never comes back!` : text;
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
// Odile wirkt nur in einer Division, dafür auch, wenn diese gerade unterwegs ist
const bellRings = () => divisionPeople(game).some(m => m.legend === 'odile');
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
  unsinkable: 'Barnaby Rusk refuses to sink: you hold on with 1 health!', rhythm: 'Three-Beat! Hachiro Namida drums up 2 spirit.', beat: 'The drums carry your attack.', heavy: 'Bram Okoro does not move an inch: only a draw.',
  stillness: 'Raizen Akatori turns the draw into a clash you won!', poisoned: 'Veshna Moor poisons their water.', poison: `The poison takes ${POISON} health.`,
  sender: 'Tatsuo Ganseki throws some of it back!', snack: 'Pema Sundrop serves dumplings: +15 health.',
};
tune('giftNotes', (lines, notes) => [...lines, ...notes.map(id => FIGHT_NOTES[id])]);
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
const legendTitle = element('summary'), legendAlbum = element('div', 'legendBox');
legendTitle.id = 'legendsTitle';
{
  const part = element('details');
  part.append(legendTitle, legendAlbum);
  $('rooms').before(part);
}
on('crewWindow', () => {
  const met = LEGEND_IDS.filter(id => game.legends[id].met).length;
  legendTitle.parentNode.hidden = !shows('legends');
  legendTitle.textContent = `Legends (${met} of ${LEGEND_IDS.length} met)`;
  legendAlbum.replaceChildren(element('p', 'label', `Aboard: ${legendsAboard()} of ${LEGENDS_ABOARD}. Click somebody to learn more.`), ...game.crew.members.filter(m => m.legend).map(m => giftLine(m.legend, true)), albumPages());
  for (const row of $('crewMembers').children) if (row.member.legend) row.querySelector('.demote').textContent = 'Let go';
});

// ---------- Album ----------
const LEGEND_SEA_NAMES = ['The four oceans', 'Grand Line', 'New World'];
function legendState(id) {
  const r = game.legends[id], { she } = LEGENDS[id];
  if (r.state === 'crew') {
    const division = game.divisions.find(d => d.members.some(m => m.legend === id));
    return legendAboard(id) ? 'In your crew' : division ? `Serves in your ${divisionName(division)}` : tuned('legendState', '', id);
  }
  if (r.state === 'dead') return she ? 'Gave her life for you' : 'Gave his life for you';
  if (!r.met) return r.state === 'here' && r.heard ? `Seen ${legendPlace(id)}` : LEGENDS[id].hint;
  if (r.state === 'here') return `Now ${legendPlace(id)}`;
  return LEGENDS[id].place === 'prisoner' && !r.friend ? 'Caught by the marines again. Beat their ships.' : 'Away for now, but sure to turn up again.';
}
function albumPages() {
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
  return book;
}
function showLegend(id) {
  const r = game.legends[id], view = element('div', 'legendMeet'), facts = element('div', 'legendFacts');
  if (r.met) view.append(legendPoster(id));
  else { const box = element('div', 'albumShadow'); box.append(legendShadow(id)); view.append(box); }
  facts.append(element('p', r.state === 'dead' ? 'warning' : 'fresh', legendState(id)));
  if (!r.met && LEGENDS[id].sea < legendArea()) facts.append(element('p', '', 'You missed this one, but legends travel. They turn up again in later seas, and stronger.'));
  if (r.met) facts.append(...(r.state === 'crew' || r.state === 'dead' ? [giftLine(id)] : legendAbout(id)));
  view.append(facts);
  ask({ title: r.met ? LEGENDS[id].name : r.heard ? LEGENDS[id].title : 'Unknown legend', content: view, buttons: [{ label: 'Close' }] });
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
// Gemalt mit den Bausteinen aus js/portraits.js, aber jedes mit festem Aussehen, goldenem Saum am Mantel und eigenen Besonderheiten.
// hair, coat, shirt = [Farbe, hell, dunkel] · hat: Schlüssel aus HATS oder 'hood' · mouth: smile, grin, calm oder none · extra malt zuletzt
const LEGEND_LOOKS = {
  mirelle: { skin: 4, hair: ['#d96aa0', '#f9a8cc', '#a0446f'], cut: 'wavy', jaw: 'fine', hat: 'bandana', scarf: ['#d23b30', '#f06a5a', '#9a241c'], coat: ['#2f5a58', '#4f8a80', '#1c3a3a'], shirt: ['#f1e8d0', '#ffffff', '#c9bc98'], eyes: '#2f9a5a', mouth: 'smile',
    extra({ p, both }) { both(GOLD, 6, 19, 2, 1); both(GOLD, 5, 20, 1, 3); both(GOLD, 8, 20, 1, 3); both(GOLD, 6, 23, 2, 1); p('#f8f0e0', 19, 28, 6, 8); p('#a99c80', 20, 30, 4); p('#a99c80', 20, 32, 3); p('#d8322a', 22, 34, 2); } },      // Quittung in der Tasche
  barnaby: { skin: 1, hair: ['#dfe3ec', '#ffffff', '#a9b1c2'], cut: 'slick', jaw: 'broad', coat: ['#2c4a7a', '#4a70a8', '#1a2e50'], shirt: ['#e8e2d2', '#ffffff', '#b8b09c'], eyes: '#2a5a9a', mouth: 'none',
    extra({ p, rows }) { rows(OUTLINE, 19, [8, 9, 9, 9, 8, 8, 7, 6, 4]); rows('#dfe3ec', 19, [7, 8, 8, 8, 7, 7, 6, 4]); p('#ffffff', 9, 20, 3, 4); p('#a9b1c2', 20, 21, 3, 3); p('#a9b1c2', 14, 24, 4, 1); p(OUTLINE, 12, 21, 8, 2); p('#c86a5a', 13, 21, 6);
      p(OUTLINE, 8, 12, 16, 1); p(OUTLINE, 17, 13, 6, 6); p('#3a3040', 18, 14, 4, 3); for (const y of [30, 33]) p('#2f64b0', 8, y, 16); p('#d9482c', 11, 27, 10, 3); p('#fff6e0', 11, 28, 10); } },      // Rettungsring um den Hals
  tansy: { skin: 0, hair: ['#2f8a5a', '#5ec48a', '#1c5c3a'], cut: 'buns', jaw: 'fine', coat: ['#a8733c', '#d29a5a', '#6e4822'], shirt: ['#3c5a7a', '#5a80a8', '#27405a'], eyes: '#5a3820', mouth: 'smile',
    extra({ p, both }) { both('#c08a2c', 9, 13, 6, 1); both('#c08a2c', 9, 18, 6, 1); both('#c08a2c', 9, 13, 1, 6); both('#c08a2c', 14, 13, 1, 6); p('#c08a2c', 15, 15, 2); both('rgba(220, 244, 255, .3)', 10, 14, 4, 4);
      p(OUTLINE, 1, 25, 11, 11); p('#f1dfb4', 2, 26, 9, 10); p('#c9a468', 2, 26, 9); p('#3f7f9c', 3, 29, 3, 2); p('#a8733c', 6, 31); p('#a8733c', 5, 33); for (const [x, y] of [[8, 30], [10, 30], [9, 31], [8, 32], [10, 32]]) p('#d8322a', x, y); } },      // Karte mit X
  hachiro: { skin: 2, hair: ['#d9702a', '#fba45c', '#a54c14'], cut: 'spikes', jaw: 'square', coat: ['#7a1f24', '#a83a34', '#4e1216'], shirt: ['#e8b83e', '#ffe89a', '#9a6a18'], eyes: '#3a2a20', brow: 'angry', mouth: 'grin',
    extra({ p, both }) { both('#ffffff', 9, 18, 3); both('#d8261c', 9, 19, 3, 2); p('#d8261c', 15, 10, 2, 5); for (const [x, y] of [[23, 24]]) { p(OUTLINE, x - 1, y, 10, 12); p('#8c1f1a', x, y + 1, 8, 10); p('#f1e8d0', x, y + 1, 8, 3); p(GOLD, x, y + 4, 8); for (const n of [0, 3, 6]) p(GOLD, x + n, y + 7, 2, 2); } } },      // Trommel
  odile: { skin: 4, hair: ['#2b2430', '#4d4258', '#17121b'], cut: 'long', jaw: 'fine', hat: 'hood', coat: ['#28304a', '#46527a', '#151a2c'], shirt: ['#c4ccd6', '#eef4fa', '#8c98a8'], eyes: '#5a6a9a', mouth: 'calm',
    extra({ p }) { p('#b04a40', 20, 11, 1, 10); p('#e89080', 21, 12, 1, 8); p(OUTLINE, 13, 27, 6, 7); p(GOLD, 14, 28, 4, 4); p(GOLD_LIGHT, 14, 28, 1, 4); p(GOLD_DARK, 13, 32, 6); p(OUTLINE, 15, 33, 2); } },      // Glocke
  shiori: { skin: 4, hair: ['#cdd6e8', '#ffffff', '#97a3c0'], cut: 'long', jaw: 'fine', coat: ['#4a3a78', '#7462aa', '#2e2350'], shirt: ['#f8f0e0', '#ffffff', '#cbbfa4'], eyes: '#ffffff', mouth: 'calm',
    extra({ p, both, rows }) { both('#eefcff', 11, 15, 3, 3); both('#9ad8f0', 12, 16); p(OUTLINE, 14, 8, 4, 5); p('#5fd8f0', 15, 9, 2, 3); p('#ffffff', 15, 9); rows('#5c6aa8', 32, [9, 9]); p(GOLD, 14, 32, 4, 2); } },
  bram: { skin: 3, hair: ['#2b2430', '#4d4258', '#17121b'], cut: 'short', jaw: 'broad', hat: 'shipwright', coat: ['#5c6878', '#8c98a8', '#3a4452'], shirt: ['#b06a1c', '#dc9438', '#74430e'], eyes: '#3a2a20', brow: 'angry', mouth: 'none',
    extra({ p, both, rows }) { rows(OUTLINE, 19, [8, 9, 9, 9, 8, 7, 5]); rows('#2b2430', 19, [7, 8, 8, 8, 7, 6]); p('#4d4258', 9, 20, 2, 3); p('#8a3a34', 13, 21, 6); both(OUTLINE, 0, 25, 10, 7); both('#8c98a8', 0, 26, 9, 5); both('#dfe6ee', 0, 26, 9, 1); both('#4d5666', 3, 28, 2, 2); both('#4d5666', 7, 28, 1, 2); } },      // Amboss-Schultern
  fennick: { skin: 0, hair: ['#b8402c', '#e2705a', '#862818'], cut: 'spikes', jaw: 'long', coat: ['#e8dcc4', '#ffffff', '#b8a888'], shirt: ['#b8402c', '#e2705a', '#862818'], eyes: '#d88a10', mouth: 'smile',
    extra({ p }) {                     // Papiermaske, halb zur Seite geschoben
      for (const x of [5, 16]) { p(OUTLINE, x, 0, 7, 7); p('#ffffff', x + 1, 1, 5, 6); p('#e2502c', x + 2, 2, 2, 4); }
      p(OUTLINE, 5, 5, 18, 9); p(OUTLINE, 6, 13, 9, 7); p(OUTLINE, 7, 19, 6, 2); p('#ffffff', 6, 6, 16, 7); p('#ffffff', 7, 13, 7, 6); p('#ffffff', 8, 19, 4); p('#d8ccc0', 20, 7, 2, 6); p('#d8ccc0', 13, 13, 1, 6);
      p('#e2502c', 13, 5, 2, 6); p('#e2502c', 6, 8, 3, 1); p('#e2502c', 19, 8, 3, 1); p(OUTLINE, 9, 14, 4, 1); p(OUTLINE, 8, 13, 1, 1); p(OUTLINE, 8, 18, 3, 2); p('#e2502c', 7, 16, 2); } },
  veshna: { skin: 1, hair: ['#7a4bb8', '#a981e6', '#54308a'], cut: 'wavy', jaw: 'fine', hat: 'doctor', coat: ['#dfe5ec', '#ffffff', '#a9b6c4'], shirt: ['#3f6a34', '#5c9a4a', '#284622'], eyes: '#5aa82a', brow: 'angry', mouth: 'none',
    extra({ p, rows }) { rows(OUTLINE, 18, [8, 8, 8, 8, 7, 5, 3]); rows('#e8f0ee', 18, [7, 7, 7, 7, 6, 4]); p('#b4c8c4', 10, 20, 12); p('#b4c8c4', 11, 22, 10); p(OUTLINE, 22, 24, 7, 11); p('#d8eef8', 24, 25, 3, 3); p('#6ad03a', 23, 28, 5, 6); p('#c8ff8a', 23, 28, 2, 3); p('#2a5a1a', 25, 31, 2, 2); } },      // Giftfläschchen
  tatsuo: { skin: 2, hair: ['#2b2430', '#4d4258', '#17121b'], cut: 'knot', jaw: 'broad', coat: ['#4a4a40', '#6c6c5c', '#2c2c26'], shirt: ['#c98a5b', '#dea678', '#a56a40'], eyes: '#c04a1c', brow: 'angry', mouth: 'calm',
    extra({ p, both }) { p('#b04a40', 12, 19, 8); for (const x of [13, 16, 19]) p('#b04a40', x, 18, 1, 3); p(OUTLINE, 7, 24, 18, 5); p('#8c98a8', 8, 25, 16, 3); p('#dfe6ee', 8, 25, 16); p('#4d5666', 15, 26, 2, 2); for (const [x, y] of [[4, 28], [6, 31], [9, 33]]) { both(OUTLINE, x, y, 5, 4); both('#aab6c4', x + 1, y + 1, 3, 2); both(OUTLINE, x + 2, y + 1, 1, 1); } } },
  ilsabet: { skin: 0, hair: ['#d9a63a', '#f6d674', '#a97a1e'], cut: 'long', jaw: 'fine', hat: 'archaeologist', coat: ['#3c5a3c', '#5c845c', '#253a26'], shirt: ['#f1e8d0', '#ffffff', '#c9bc98'], eyes: '#2a5a9a', mouth: 'calm',
    extra({ p }) { p(GOLD, 17, 13, 6); p(GOLD, 17, 18, 6); p(GOLD, 17, 13, 1, 6); p(GOLD, 22, 13, 1, 6); p('rgba(220, 244, 255, .35)', 18, 14, 4, 4); for (let y = 19; y < 29; y += 2) p(GOLD, 23, y); p(OUTLINE, 1, 26, 11, 10); p('#8c1f1a', 2, 27, 9, 9); p('#d8322a', 2, 27, 9); p('#f1dfb4', 10, 28, 1, 8); p(GOLD, 4, 30, 4, 3); } },      // Buch
  pema: { skin: 1, hair: ['#dfe3ec', '#ffffff', '#a9b1c2'], cut: 'side', jaw: 'round', hat: 'cook', coat: ['#e6ebf1', '#ffffff', '#b8c2ce'], shirt: ['#d8322a', '#ff7a6a', '#8c1f1a'], eyes: '#5a3820', mouth: 'smile',
    extra({ p, both }) { both(SKINS[1][1], 9, 19, 2); both(SKINS[1][1], 12, 19, 1, 2); p(SKINS[1][1], 12, 11, 8); p(OUTLINE, 21, 28, 11, 8); p('#4d5666', 22, 30, 10, 6); p('#8c98a8', 22, 29, 10, 1); p('#f0a030', 23, 28, 7, 1); p('#ffe07a', 25, 28, 2); for (const [x, y] of [[24, 24], [27, 22], [25, 20]]) p('rgba(255, 255, 255, .6)', x, y, 2, 2); } },      // dampfender Topf
  raizen: { skin: 1, hair: ['#2b2430', '#4d4258', '#17121b'], cut: 'tail', jaw: 'long', hat: 'straw', coat: ['#26364a', '#40587a', '#162232'], shirt: ['#3a3c48', '#585b6a', '#24252e'], eyes: '#3a2a20', brow: 'calm', mouth: 'calm',
    extra({ p, both }) { p('rgba(20, 10, 20, .32)', 9, 10, 14, 4); both(OUTLINE, 11, 16, 3, 1); p('#2b2430', 12, 20, 8); p('#2b2430', 13, 23, 6, 3); p('#4d4258', 14, 23, 1, 3); p('#2b2430', 15, 26, 2, 3); for (let n = 0; n < 7; n++) p('#a8b4c8', 20 - n, 28 + n, 2); } },
  cassia: { skin: 4, hair: ['#7a4bb8', '#a981e6', '#54308a'], cut: 'wavy', jaw: 'fine', coat: ['#8a1c3a', '#c04462', '#5a0e24'], shirt: ['#2a2430', '#4d4258', '#17121b'], eyes: '#c0262e', mouth: 'smile',
    extra({ p, both, rows }) { rows(OUTLINE, 5, [8, 9, 9, 9]); rows(GOLD, 6, [8, 8]); p(GOLD_LIGHT, 8, 6, 9); both(OUTLINE, 8, 2, 4, 4); both(GOLD, 9, 3, 2, 4); p(OUTLINE, 13, 0, 6, 6); p(GOLD, 14, 1, 4, 6); p(GOLD_LIGHT, 14, 1, 1, 5); p('#e0305a', 15, 3, 2, 3); both('#5ff5ff', 11, 6, 2, 1);
      for (let n = 0; n < 8; n++) { both(OUTLINE, 2 + n, 24 + n % 2, 2, 5); both(n % 2 ? '#f4ecdc' : '#cbbb9c', 2 + n, 25 + n % 2, 2, 3); } p(GOLD, 14, 28, 4, 2); p('#e0305a', 15, 30, 2, 2); } },
  sazan: { skin: 4, hair: ['#cdd6e8', '#ffffff', '#97a3c0'], cut: 'spikes', jaw: 'long', coat: ['#1e2438', '#3c486c', '#10141f'], shirt: ['#2f7f80', '#58b8b0', '#1c5052'], eyes: '#2a7ac8', brow: 'calm', mouth: 'grin',
    extra({ p }) { p('#f0a010', 18, 15, 2, 3); p('#140e18', 18, 16); p('#8a3fd0', 9, 18, 1, 3); p('#c48aff', 10, 19, 1, 3); p(GOLD, 9, 27, 1, 3); p(OUTLINE, 5, 28, 9, 8); p(OUTLINE, 6, 27, 7, 10); p(GOLD, 6, 28, 7, 8); p('#fff6e0', 7, 29, 5, 6); p(OUTLINE, 9, 30, 1, 3); p(OUTLINE, 7, 32, 3, 1); } },      // Uhr, die rückwärts geht
};
// Malt auch andere mit festem Aussehen (js/blades.js), trim ist die Farbe des Saums
function drawLegend(id, looks = LEGEND_LOOKS[id], person = LEGENDS[id]) {
  const { skin, hair, cut, jaw, hat, scarf, coat, shirt, eyes, brow, mouth, extra, trim = [GOLD, GOLD_LIGHT] } = looks, { haki = [], fruit, weapon, she } = person, [face, dark, light] = SKINS[skin], style = HAIR_CUTS[cut], [h, hl, hd] = hair;
  return sprite(p => {
    const b = brush(p), { both, rows } = b, hooded = hat === 'hood', senses = haki.includes('observation');
    if (haki.includes('conqueror')) drawBolts(p, seeded(5), ['#2a0410', '#d8203a', '#ffb0b8']);
    if (fruit === 'paramecia') for (const [x, y] of [[1, 9], [26, 14], [27, 3], [0, 18]]) { p('#c48aff', x + 1, y, 3); p('#c48aff', x, y + 1, 1, 3); p('#8a3fd0', x + 4, y + 1, 1, 3); p('#8a3fd0', x + 1, y + 4, 3); }
    if (weapon) drawCarried(p, weapon);
    if (hooded) { shape(b, coat[2], 3, [6, 9, 11, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12]); rows(coat[0], 4, [7, 9, 10, 11, 11]); }
    else style.back?.(b, hair);
    // Mantel mit goldenem Saum, darunter das Hemd
    shape(b, coat[2], 26, [9, 13, 15, 15, 15, 15, 15, 15, 15, 15]); rows(coat[0], 26, [9, 13, 14, 14, 14, 14, 14, 14, 14, 14]); p(coat[1], 3, 28, 4, 8);
    p(OUTLINE, 11, 22, 10, 6); p(dark, 12, 22, 8, 6);
    shape(b, shirt[0], 27, [5, 8, 8, 8, 8, 8, 8, 8, 8]); p(shirt[1], 9, 29, 3, 7); p(shirt[2], 15, 29, 1, 7); both(trim[0], 7, 28, 1, 8); p(trim[1], 7, 28, 1, 3);
    if (haki.includes('armament')) drawFist(p, 0, 22);
    // Kopf
    if (!hooded) { both(OUTLINE, 6, 14, 3, 6); both(face, 7, 15, 2, 4); both(dark, 7, 17, 1, 2); }
    shape(b, face, FACE_Y, JAWS[jaw]);
    JAWS[jaw].forEach((half, r) => { p(dark, 16 + half - (r > 10 ? 3 : 2), FACE_Y + r, r > 10 ? 3 : 2); if (r > JAWS[jaw].length - 3) p(dark, 16 - half, FACE_Y + r, half * 2); });
    p(light, 10, 13, 2, 3); p(dark, 10, 12, 12);
    if (she) both('#f08a80', 10, 19, 2);
    both('#ffffff', 11, 15, 3, 3); both(eyes, 12, 15, 2, 3); both('#140e18', 13, 16); both('#ffffff', 12, 15); both(OUTLINE, 10, 14, 4); if (she) both(OUTLINE, 10, 15);
    if (senses) { both('rgba(60, 230, 255, .55)', 8, 15, 2, 2); both('rgba(140, 250, 255, .5)', 11, 18, 3); }
    if (brow === 'angry') { both(hd, 10, 12, 3, 2); both(hd, 12, 13, 3); } else both(hd, 10, 13, 4);
    p(dark, 15, 17, 2, 2); p(dark, 14, 19, 4); p(light, 15, 17, 1, 2);
    if (mouth === 'smile') { p(she ? '#c23a4a' : '#7a2f2a', 13, 21, 6); p('#7a2f2a', 12, 20); p('#7a2f2a', 19, 20); } else if (mouth === 'grin') { p(OUTLINE, 12, 21, 8, 3); p('#ffffff', 13, 21, 6, 2); p('#c8d0d8', 15, 21, 1, 2); p('#c8d0d8', 17, 21, 1, 2); } else if (mouth === 'calm') p(she ? '#c23a4a' : '#8a3a34', 14, 21, 4);
    // Haare und Hut
    if (hooded) { rows(coat[0], 6, [9, 9, 9]); rows(h, 9, [7, 6]); p(hl, 10, 9, 5); both(h, 9, 11, 2, 7); both(coat[0], 5, 9, 3, 15); p(coat[1], 5, 9, 1, 12); p(coat[1], 9, 6, 6); }
    else if (hat) { p(h, 8, 10, 2, 6); p(h, 22, 10, 2, 6); p(hl, 8, 10, 1, 4); if (style.back && cut !== 'tail') both(h, 7, 12, 2, 10); HATS[hat](b, 3, scarf); }
    else style.front(b, hair);
    extra?.(b);
  }, PORTRAIT_W, PORTRAIT_H);
}
const legendArts = new Map();
function legendArt(id) {
  if (!legendArts.has(id)) legendArts.set(id, drawLegend(id));
  return legendArts.get(id);
}
tune('portraitArt', (art, name) => { const id = LEGEND_IDS.find(id => LEGENDS[id].name === name); return id ? legendArt(id) : art; });
function legendShadow(id) {
  const shadow = copyCanvas(legendArt(id), 'portrait shadow'), g = shadow.getContext('2d');
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#0b1626';
  g.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);
  return shadow;
}
