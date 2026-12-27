// ---------- Eigene Gebiete: eroberte Inseln und freie, auf denen man seine Flagge gehisst hat ----------
// island.own = { rate }, Berry pro Minute Spielzeit. Bewacht werden alle zusammen von den Divisions (js/divisions.js).
// Greift jemand an, steht er wie sonst unter island.enemy. Bis er besiegt ist, bringt die Insel nichts ein.
function claimIsland(island, share = 1) {
  const [min, max] = TERRITORY_LUCK, tiles = islandTiles(island).length;
  const rate = TERRITORY_INCOME[islandArea(island)] * share * tiles * (min + (max - min) * Math.random());
  island.own = { rate: Math.round(rate / 1000) * 1000 };
}
// Merrow Deep ist nur ein Durchgang. Wo noch ein Kaiser erscheint (emperorDue), lässt sich nichts besetzen.
const canClaim = island => !island.own && !island.enemy && island.kind !== 'deep' && island.emperorDue === undefined;
// Erst wer stark genug ist, darf freie Inseln beanspruchen, selbst oder durch eine Division. Eroberte gehören einem immer.
const claimAtk = island => CLAIM_ATK[islandArea(island)];
const strongEnough = island => fullCrewAtk() >= claimAtk(island);
function raiseFlag(island) {
  if (!canClaim(island) || !strongEnough(island) || placeUnderShip() !== island) return;
  claimIsland(island, PEACEFUL_INCOME);
  playSound('coin');
  playSound('outpost', .1);
  showToast(`${island.name} is yours now and earns ${formatBerry(islandIncome(island))} per minute!`);
  openService = 'territory';
  afterDeal();
  emit('flagRaised', island);
}
function claimOffer(island) {
  const deal = element('div', 'deal claim'), ready = strongEnough(island), need = claimAtk(island).toLocaleString('en-US');
  deal.append(button(ready ? 'Raise your flag' : `Raise your flag (needs ${need} ATK)`, ready, () => raiseFlag(island)));
  return [element('p', '', 'This island belongs to nobody. Make it yours and it earns Berry for you.'),
    ...(ready ? [] : [element('p', 'warning', `Nobody respects your flag yet. You need ${need} ATK to claim an island here, and you have ${fullCrewAtk().toLocaleString('en-US')}.`)]), deal];
}
const myTerritories = () => game.islands.filter(i => i.own && inMySea(i));
const islandIncome = island => island.own.rate * (hasPoneglyph('wealth') ? 1 + WEALTH_BONUS : 1);      // Berry pro Minute
const earnsUnderAttack = () => tuned('earnsUnderAttack', false);
const territoryIncome = () => myTerritories().reduce((sum, i) => sum + (i.enemy && !earnsUnderAttack() ? 0 : i.own.rate), 0) * (hasPoneglyph('wealth') ? 1 + WEALTH_BONUS : 1);
const attackedIslands = () => myTerritories().filter(i => i.enemy);
const listNames = islands => islands[0].name + (islands.length > 1 ? ` and ${islands.length - 1} more` : '');

// So viel ATK braucht eine Insel, damit sie niemand mehr angreift
function safeAtk(island) {
  const area = islandArea(island), [start, end] = TERRITORY_SAFE[area];
  const progress = island.kind ? 1 : island.route === undefined ? 0 : island.step / (ROUTE_LENGTH - 1);
  return tuned('safeAtk', Math.round((start + (end - start) * progress) / 10) * 10, island);
}
// Die Wache teilt sich auf alle Inseln in diesem Meer auf
const safeTotal = () => myTerritories().reduce((sum, island) => sum + safeAtk(island), 0);
const attackChance = () => Math.max(0, 1 - guardAtk() / (safeTotal() || 1));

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
  if ([...texts.map(Number), ...Object.values(ROOMS).map(({ price }) => roomPrice(price))].some(price => price <= game.berry && price > game.berry - paid)) showPlace(shownPlace);
}

// Alle paar Minuten sucht sich jemand Gebiete aus, je stärker die Wache, desto seltener. Wer viele hat, wird an mehreren Stellen gleichzeitig angegriffen.
function attackTerritory() {
  const here = placeUnderShip(), chance = attackChance();
  const targets = myTerritories().filter(i => i !== here && !i.enemy);
  const attacked = [];
  for (let n = Math.ceil(myTerritories().length / TERRITORIES_PER_ATTACK) - attackedIslands().length; n > 0 && targets.length; n--) {
    const [island] = targets.splice(tuned('raidTarget', randInt(0, targets.length - 1), targets), 1);
    if (Math.random() >= chance) continue;
    island.enemy = randomRaiders(safeAtk(island));
    attacked.push(island);
  }
  if (!attacked.length) return true;
  if (!guardAtk()) {                 // sonst kümmert sich eine Division darum
    playSound(tuned('raidSound', 'danger', attacked));
    showToast(attacked.length > 1 ? `${listNames(attacked)} are under attack!` : `${attacked[0].name} is under attack by the ${attacked[0].enemy.name}!`, 8000);
  }
  unsaved = true;
  drawMiniBase();
  updateHud();
  if (attacked.includes(shownPlace)) showPlace(shownPlace);
  if (!$('crewPanel').hidden) showCrew(game);
  return true;
}
// Angreifer etwa so stark wie die Wache, die diese eine Insel für völlige Ruhe bräuchte. Geld haben sie keins dabei.
function randomRaiders(safe) {
  const [min, max] = RAIDER_STRENGTH, total = safe * (min + (max - min) * Math.random());
  const shares = Array.from({ length: randInt(3, 8) }, () => .5 + Math.random()), sum = shares.reduce((a, b) => a + b);
  const crew = shares.sort((a, b) => b - a).map(share => ({ name: randomName(), atk: Math.max(1, Math.round(total * share / sum)), role: randomRole(), haki: [], fruit: null }));
  const faction = randomFaction();
  if (faction !== 'marines') armSome(crew);
  return { name: randomCrewName(faction, usedCrewNames()), faction, crew, berry: 0 };
}

function territoryContent(island) {
  return [
    element('p', '', `This island is yours. It earns ${formatBerry(islandIncome(island))} per minute.`), ...(game.divisions.length ? guardStrength() : []),
    ...(guardAtk() ? [] : [element('p', 'warning', game.divisions.length ? `Nobody guards your islands right now, because ${yourDivisions()} ${game.divisions.length > 1 ? 'are' : 'is'} busy or ${game.divisions.length > 1 ? 'have' : 'has'} no commander.`
      : `Nobody guards your islands yet. A Division can do it. You can found one in the crew window for ${formatBerry(DIVISION_PRICES[0])}.`)]),
  ];
}

// Übersicht im Crew-Fenster
function territoryRows() {
  const islands = myTerritories(), attacked = attackedIslands();
  if (!islands.length) return [element('p', '', 'None yet. Raise your flag on a free island, or take one from pirates or marines.')];
  return [
    element('p', '', `${islands.length} ${islands.length === 1 ? 'island' : 'islands'}, ${formatBerry(territoryIncome())} per minute`),
    ...(attacked.length ? [element('p', 'warning', `Under attack: ${attacked.map(i => i.name).join(', ')}. ${earnsUnderAttack() ? 'They still earn, but defend' : 'You earn nothing there until you defend'} ${attacked.length > 1 ? 'them' : 'it'}!`)] : []),
  ];
}

// ---------- Ein Meer für immer verlassen ----------
function territoryWarning() {
  const count = myTerritories().length;
  const text = (count ? `You will lose your ${count === 1 ? 'island' : `${count} islands`} here for good.` : '') + tuned('leaveText', '') + (game.divisions.length ? ` ${game.divisions.length > 1 ? 'Your Divisions come' : 'Your Division comes'} with you.` : '');
  return text && '\n' + text.trim();
}
function abandonTerritories() {
  recallDivisions();
  emit('leaveSea');
  for (const island of myTerritories()) delete island.own;
  afterDeal();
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
