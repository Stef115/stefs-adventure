// ---------- Eigene Gebiete: eroberte Inseln und freie, auf denen man seine Flagge gehisst hat ----------
// island.own = { rate, guards: { members: [...], deckhands: { count, atk } } }, rate ist Berry pro Minute Spielzeit.
// Greift jemand an, steht er wie sonst unter island.enemy. Bis er besiegt ist, bringt die Insel nichts ein.
function claimIsland(island, share = 1) {
  const [min, max] = TERRITORY_LUCK, tiles = islandTiles(island).length;
  const rate = TERRITORY_INCOME[islandArea(island)] * share * tiles * (min + (max - min) * Math.random());
  island.own = { rate: Math.round(rate / 1000) * 1000, guards: { members: [], deckhands: { count: 0, atk: 0 } } };
}
// Merrow Deep ist nur ein Durchgang. Wo noch ein Kaiser erscheint (emperorDue), lässt sich nichts besetzen.
const canClaim = island => !island.own && !island.enemy && island.kind !== 'deep' && island.emperorDue === undefined;
function raiseFlag(island) {
  if (!canClaim(island) || placeUnderShip() !== island) return;
  claimIsland(island, PEACEFUL_INCOME);
  playSound('coin');
  showToast(`${island.name} is yours now and earns ${formatBerry(islandIncome(island))} per minute!`);
  openService = 'territory';
  afterDeal();
}
function claimOffer(island) {
  const deal = element('div', 'deal claim');
  deal.append(button('Raise your flag', true, () => raiseFlag(island)));
  return [element('p', '', 'This island belongs to nobody. Make it yours and it earns Berry for you.'), deal];
}
const myTerritories = () => game.islands.filter(i => i.own && inMySea(i));
const islandIncome = island => island.own.rate * (hasPoneglyph('wealth') ? 1 + WEALTH_BONUS : 1);      // Berry pro Minute
const territoryIncome = () => myTerritories().reduce((sum, i) => sum + (i.enemy ? 0 : i.own.rate), 0) * (hasPoneglyph('wealth') ? 1 + WEALTH_BONUS : 1);
const attackedIslands = () => myTerritories().filter(i => i.enemy);
const listNames = islands => islands[0].name + (islands.length > 1 ? ` and ${islands.length - 1} more` : '');

// ATK der Wache; Lower tier members kennen sich an Land aus und zählen dort viel mehr
const guardAtk = island => sumAtk(island.own.guards.members) + island.own.guards.deckhands.atk * GUARD_DECKHAND_FACTOR;
// Ab so viel ATK greift niemand mehr an
function safeAtk(island) {
  const area = islandArea(island), [start, end] = TERRITORY_SAFE[area];
  const progress = island.kind ? 1 : island.route === undefined ? 0 : island.step / (ROUTE_LENGTH - 1);
  return Math.round((start + (end - start) * progress) / 10) * 10;
}
const attackChance = island => Math.max(0, 1 - guardAtk(island) / safeAtk(island));

let incomeShownAt = 0;
function tickIncome(now, passed) {
  game.income += territoryIncome() * passed / 60e3;
  if (now - incomeShownAt < INCOME_EVERY_MS || game.income < 1) return;
  incomeShownAt = now;
  const paid = Math.floor(game.income);
  game.income -= paid;
  game.berry += paid;
  unsaved = true;
  updateHud();
  showIncome(paid);
}
// Offene Fenster zeigen das neue Geld, und was man sich jetzt leisten kann, lässt sich anklicken
function showIncome(paid) {
  if (!$('crewPanel').hidden) $('crewStats').querySelector('.berry').textContent = formatBerry(game.berry);
  if (!shownPlace || $('dialog').open) return;
  const texts = [...$('placeInfo').querySelectorAll('button:disabled')].map(b => b.textContent.match(/([\d,]+) Berry/)?.[1].replace(/,/g, '')).filter(Boolean);
  if ([...texts.map(Number), ...Object.values(ROOMS).map(shipPrice)].some(price => price <= game.berry && price > game.berry - paid)) showPlace(shownPlace);
}

// Alle paar Minuten sucht sich jemand schlecht bewachte Gebiete aus. Wer viele hat, wird an mehreren Stellen gleichzeitig angegriffen.
function attackTerritory() {
  const here = placeUnderShip();
  const targets = myTerritories().filter(i => i !== here && !i.enemy && attackChance(i) > 0);
  const attacked = [];
  for (let n = Math.ceil(myTerritories().length / TERRITORIES_PER_ATTACK) - attackedIslands().length; n > 0 && targets.length; n--) {
    const [island] = targets.splice(randInt(0, targets.length - 1), 1);
    if (Math.random() >= attackChance(island)) continue;
    island.enemy = randomRaiders(safeAtk(island));
    attacked.push(island);
  }
  if (!attacked.length) return true;
  playSound('danger');
  showToast(attacked.length > 1 ? `${listNames(attacked)} are under attack!` : `${attacked[0].name} is under attack by the ${attacked[0].enemy.name}!`, 8000);
  unsaved = true;
  drawMiniBase();
  updateHud();
  if (attacked.includes(shownPlace)) showPlace(shownPlace);
  if (!$('crewPanel').hidden) showCrew(game);
  return true;
}
// Angreifer etwa so stark wie die Wache, die für völlige Ruhe nötig wäre. Geld haben sie keins dabei.
function randomRaiders(safe) {
  const [min, max] = RAIDER_STRENGTH, total = safe * (min + (max - min) * Math.random());
  const shares = Array.from({ length: randInt(3, 8) }, () => .5 + Math.random()), sum = shares.reduce((a, b) => a + b);
  const crew = shares.sort((a, b) => b - a).map(share => ({ name: randomName(), atk: Math.max(1, Math.round(total * share / sum)), role: randomRole(), haki: [], fruit: null }));
  const faction = randomFaction();
  if (faction !== 'marines') armSome(crew);
  return { name: randomCrewName(faction, usedCrewNames()), faction, crew, berry: 0 };
}

// ---------- Leute zurücklassen und abholen ----------
// So viel ATK haben n von ihnen zusammen (jeder hat 1 bis 3)
function deckhandShare({ count, atk }, n) {
  const rest = count - n;
  return Math.min(3 * n, atk - rest, Math.max(n, atk - 3 * rest, Math.round(atk * n / count)));
}
const isGuarded = island => guardAtk(island) >= safeAtk(island);
// So viele Lower tier members vom Schiff braucht die Insel noch, bis niemand mehr angreift
function deckhandsNeeded(island) {
  const { deckhands } = game.crew, missing = safeAtk(island) - guardAtk(island);
  if (missing <= 0) return 0;
  let n = 1;
  while (n < deckhands.count && deckhandShare(deckhands, n) * GUARD_DECKHAND_FACTOR < missing) n++;
  return Math.min(n, deckhands.count);
}
function moveDeckhands(from, to, n) {
  const atk = deckhandShare(from, n);
  from.count -= n; from.atk -= atk;
  to.count += n; to.atk += atk;
  afterDeal();
}
// Wer beschäftigt ist, bleibt an Bord, und einer muss noch kämpfen können
const canLeaveGuard = () => fighters().length > 1;
function leaveGuard(island, member) {
  if (isGuarded(island) || !canLeaveGuard()) return;
  game.crew.members = game.crew.members.filter(m => m !== member);
  island.own.guards.members.push(member);
  afterDeal();
}
function fetchGuard(island, member) {
  if (crewIsFull()) return;
  const { guards } = island.own;
  guards.members = guards.members.filter(m => m !== member);
  game.crew.members.push(member);
  afterDeal();
}

// Beim Verschieben soll jeder Knopf dort bleiben, wo man ihn gerade angeklickt hat. Sonst holt ein zweiter Klick auf
// "Leave" jemanden zurück. Deshalb steht Fetch immer unter Leave, und die Liste der Crew behält ihre Höhe, wenn sie kürzer wird.
let crewListHeight = 0, crewListAt = null;
function keepPlace(island, selector, change) {
  const find = s => document.querySelector(`#placeInfo ${s}`), top = () => find(selector)?.getBoundingClientRect().top;
  crewListHeight = Math.max(crewListHeight, find('.leaveList')?.offsetHeight || 0);
  crewListAt = island;
  const before = top();
  change();
  if (before !== undefined && top() !== undefined) $('placePanel').scrollTop += top() - before;
}

function territoryContent(island) {
  const { own } = island, { members, deckhands } = own.guards, crew = game.crew, atk = guardAtk(island), safe = safeAtk(island);
  const needed = deckhandsNeeded(island), guarded = isGuarded(island);
  if (crewListAt !== island || $('placePanel').hidden) crewListHeight = 0;       // frisch geöffnet
  // most: so viele auf einmal, neben dem Knopf für eine Person
  const moveRow = (label, from, to, most) => {
    const name = label.toLowerCase() + 'Tier', row = element('div', `deal ${name}`);
    const move = n => () => keepPlace(island, `.${name}`, () => moveDeckhands(from, to, n));
    row.append(button(`${label} 1`, most > 0, move(1)), button(most > 1 && most < from.count ? `${label} ${most}` : `${label} all`, most > 1, move(most)));
    return row;
  };
  const people = (list, label, enabled, action) => {
    const name = label.toLowerCase() + 'List', ul = element('ul', `members ${name}`);
    ul.append(...list.map(member => {
      const row = memberRow(member, false), b = button(label, enabled, () => keepPlace(island, `.${name}`, () => action(island, member)));
      b.className = 'demote';
      b.setAttribute('aria-label', `${label}: ${member.name}`);
      row.append(b);
      return row;
    }));
    return ul;
  };
  const bar = element('div', 'trainingBar'), fill = element('div');
  fill.style.width = Math.min(100, atk / safe * 100) + '%';
  bar.append(fill);
  const mates = fighters().filter(m => m !== crew.members[0]), busy = crew.members.length > fighters().length;
  const crewList = people(mates, 'Leave', !guarded && canLeaveGuard(), leaveGuard), hasTier = crew.deckhands.count + deckhands.count > 0;
  crewList.style.minHeight = crewListHeight + 'px';
  return [
    element('p', '', `This island is yours. It earns ${formatBerry(islandIncome(island))} per minute.`),
    element('p', '', `Guards: ${atk} / ${safe} ATK`), bar,
    element('p', 'label', atk >= safe ? 'Nobody dares to attack this island. It needs no more guards.' : 'The more ATK your guards have, the less likely an attack is.'),
    ...(hasTier ? [element('p', '', `Lower tier members on your ship: ${crew.deckhands.count}. On guard, they count ${GUARD_DECKHAND_FACTOR} times.`), moveRow('Leave', crew.deckhands, deckhands, needed)] : []),
    ...(crew.members.length > 1 || crewListHeight ? [element('p', '', busy ? 'Your crew (nobody in training can leave):' : 'Your crew:'), crewList] : []),
    ...(hasTier ? [element('p', '', `Lower tier members on guard: ${deckhands.count} (${deckhands.atk * GUARD_DECKHAND_FACTOR} ATK)`), moveRow('Fetch', deckhands, crew.deckhands, deckhands.count)] : []),
    ...(members.length ? [element('p', '', 'On guard:'), people(members, 'Fetch', !crewIsFull(), fetchGuard)] : []),
    ...(crew.members.length < 2 && !crew.deckhands.count && !members.length && !deckhands.count ? [element('p', 'label', 'You have nobody to leave here. Your captain always stays on board.')] : []),
  ];
}

// Übersicht im Crew-Fenster
function territoryRows() {
  const islands = myTerritories(), attacked = attackedIslands();
  if (!islands.length) return [element('p', '', 'None yet. Raise your flag on a free island, or take one from pirates or marines.')];
  return [
    element('p', '', `${islands.length} ${islands.length === 1 ? 'island' : 'islands'}, ${formatBerry(territoryIncome())} per minute`),
    ...(attacked.length ? [element('p', 'warning', `Under attack: ${attacked.map(i => i.name).join(', ')}. You earn nothing there until you defend ${attacked.length > 1 ? 'them' : 'it'}!`)] : []),
  ];
}

// ---------- Ein Meer für immer verlassen ----------
function territoryWarning() {
  const count = myTerritories().length;
  return count ? ` You will lose your ${count === 1 ? 'island' : `${count} islands`} here for good. Your guards come with you, and whoever finds no room becomes a lower tier member.` : '';
}
function abandonTerritories() {
  const islands = myTerritories();
  const guards = islands.flatMap(i => i.own.guards.members).sort((a, b) => fullAtk(b) - fullAtk(a));      // die Stärksten bekommen die freien Plätze
  for (const { own } of islands) {
    game.crew.deckhands.count += own.guards.deckhands.count;
    game.crew.deckhands.atk += own.guards.deckhands.atk;
  }
  for (const island of islands) delete island.own;
  for (const member of guards) {
    if (!crewIsFull()) { game.crew.members.push(member); continue; }
    addDeckhand(member);
  }
  if (islands.length) afterDeal();
}

// ---------- Die vier Kaiser der New World ----------
// Sie sitzen auf den Inseln mit rotem Poneglyph, von Westen nach Osten immer stärker, und kommen nach einer Niederlage nicht wieder.
function crownEmperor(island) {
  const { name, crew: crewName, atk, berry } = EMPERORS[island.emperorDue];
  delete island.emperorDue;
  delete island.own;
  // atk gilt mit Heimvorteil. Etwa die Hälfte davon hat der Kaiser selbst, das meiste über Haki, damit man nicht zu viel von ihm lernt.
  const total = atk / (1 + HOME_ADVANTAGE), shares = Array.from({ length: EMPEROR_COMMANDERS }, () => .7 + Math.random() * .6), sum = shares.reduce((a, b) => a + b);
  const commanders = shares.sort((a, b) => b - a).map(share =>
    ({ name: randomName(), atk: Math.round(total / 2 * share / sum / 4), role: null, haki: ['armament', 'observation'], fruit: null }));
  const emperor = { name, atk: Math.round((total - FRUITS.logia.atk - sumAtk(commanders)) / 8), role: null, haki: ['armament', 'observation', 'conqueror'], fruit: 'logia' };
  island.enemy = { name: crewName, faction: 'emperor', crew: [emperor, ...commanders], berry: berry + (island.enemy?.berry || 0) };
}
const isEmperor = place => piratesAt(place)?.faction === 'emperor';
// Auf der Insel, an der das Schiff gerade liegt, erscheint der Kaiser erst nach dem Ablegen (nur bei alten Spielständen möglich)
function crownEmperors(islands, ship) {
  islands.filter(i => i.red).sort((a, b) => a.x - b.x).forEach((island, n) => {
    island.emperorDue = n;
    const size = islandTiles(island);
    if (!size.some(([x, y]) => Math.abs(x - ship.x) <= 2 && Math.abs(y - ship.y) <= 2)) crownEmperor(island);
  });
}
