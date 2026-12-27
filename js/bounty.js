// ---------- Steckbriefe: jeder außer der Marine wird gesucht, der eigene Captain sobald er stärker geworden ist ----------
// Das Kopfgeld ergibt sich aus der ATK und einer festen Abweichung je Name, deshalb muss es nicht gespeichert werden.
function bountyOf(person) {
  if (person === game?.crew.members[0] && !game.wanted) return 0;
  return tuned('bounty', atkBounty(person), person);
}
function atkBounty(person) {
  const [min, max] = BOUNTY_LUCK, luck = min + (max - min) * (hashText(person.name + ' wanted') % 1000) / 999;
  const bounty = BOUNTY_BASE * fullAtk(person) ** BOUNTY_EXPONENT * luck;
  const step = 10 ** Math.max(4, Math.floor(Math.log10(bounty)) - 1);      // glatte Beträge wie auf echten Steckbriefen
  return Math.max(1, Math.round(bounty / step)) * step;
}
const sumBounty = people => people.reduce((sum, person) => sum + bountyOf(person), 0);
// Das zahlt die Marine, wenn man jemanden ausliefert
const rewardFor = person => Math.round(bountyOf(person) * tuned('rewardShare', REWARD_SHARE) / 1000) * 1000;
const rewardNote = () => tuned('rewardNote', '');
function payReward(people) {
  const reward = people.reduce((sum, person) => sum + rewardFor(person), 0);
  playSound('coin');
  game.berry += reward;
  afterDeal();
  return reward;
}

const bountyTag = person => element('div', 'bounty', bountyOf(person) ? `Bounty: ${bountyOf(person).toLocaleString('en-US')}` : 'No bounty yet');

function posterView(person, looks) {
  const poster = element('div', 'poster'), picture = element('div', 'posterPicture');
  picture.append(posterPortrait(person, looks));
  poster.append(element('div', 'posterWanted', 'WANTED'), picture, element('div', 'posterAlive', 'DEAD OR ALIVE'),
    element('div', 'posterName', person.name), element('div', 'posterBounty', formatBerry(bountyOf(person))), element('div', 'posterMarine', 'MARINE'));
  return tuned('poster', poster, person);
}
function showPoster(person, looks) {
  releaseKeys();
  ask({ title: 'Wanted poster', content: tuned('posterWindow', posterView(person, looks), person), buttons: [{ label: 'Close' }] });
}
// Porträt als kleiner Steckbrief, ein Klick zeigt ihn groß
function posterButton(person, looks) {
  if (looks?.marine || !bountyOf(person)) return portrait(person, looks);
  const b = button('', true, () => showPoster(person, looks));
  b.className = 'miniPoster';
  b.title = 'Show wanted poster';
  b.setAttribute('aria-label', `Show wanted poster of ${person.name}`);
  b.append(portrait(person, looks));
  return b;
}

// Der Captain bekommt seinen Steckbrief, sobald er durch einen Sieg stärker geworden ist, egal gegen wen.
// game.wanted ist erst true, wenn er ihn gesehen hat. So klappt es auch bei Spielständen, die vorher schon gekämpft haben.
const becomesWanted = () => game.wanted !== true && game.crew.members[0].atk > CAPTAIN_ATK;
function announcePoster() {
  game.wanted = true;
  unsaved = true;
  releaseKeys();
  playSound('magic');
  updateHud();
  if (!$('crewPanel').hidden) showCrew(game);
  ask({
    title: 'You are wanted!',
    text: 'The marines have put a price on your head. From now on, their ships may hunt you while you sail. The stronger you get and the more you dare, the higher your bounty.',
    content: posterView(game.crew.members[0], { captain: true }),
    buttons: [{ label: 'Continue' }],
  });
}

// ---------- Die Marine jagt den Captain ----------
const currentRegion = () => SHIP_REGIONS.find(r => regionName((r.x0 + r.x1) >> 1, r.y0) === regionName(game.ship.x, game.ship.y));
function removeShip(ship) {
  game.ships = game.ships.filter(s => s !== ship);
  for (const [x, y] of shipTiles(ship.x, ship.y, SHIPS[ship.level])) if (placeAt.get(key(x, y)) === ship) placeAt.delete(key(x, y));
  if (shownPlace === ship) hidePlace();
}
function addShip(ship) {
  game.ships.push(ship);
  for (const [x, y] of shipTiles(ship.x, ship.y, SHIPS[ship.level])) placeAt.set(key(x, y), ship);
  unsaved = true;
}
const usedCrewNames = () => new Set([...game.ships, ...game.islands.flatMap(i => i.enemy || [])].map(p => p.name));

// Bei jedem gefahrenen Tile. Ist die Zeit bis zum nächsten Überfall um (game.hunt, läuft in tickRespawns), taucht neben dem Spieler ein Marineschiff auf, so stark wie die anderen im Gebiet.
function huntPlayer(now) {
  if (!game.wanted || hasPoneglyph('hideout') || autopilot.length || game.hunt > 0 || Math.random() >= HUNT_STEP_CHANCE) return;
  const region = currentRegion(), { x: px, y: py } = game.ship;
  const near = (x, y) => Math.max(Math.abs(x - px), Math.abs(y - py)) <= 7;
  const ship = region && placeShip(region, shipBlocker(game.islands, game.ships, game.ship).blocked, usedCrewNames(), 3000, near, 'marines');
  if (!ship) return;               // gerade kein Platz, beim nächsten Tile wieder
  game.hunt = tuned('huntPause', randInt(...HUNT_MS));
  ship.hunter = true;            // nach einem Rückzug verliert es die Spur
  addShip(tuned('hunter', ship));
  startEncounter('hunt', () => askForHunt(ship), now);
}
function askForHunt(ship) {
  releaseKeys();
  reopenFight = () => askForHunt(ship);
  const atk = sumAtk(ship.crew), chance = battleChance(ship), toll = Math.floor(game.berry * tuned('escapeCost', ESCAPE_COST));
  const buttons = [
    ...fightButtons(ship, 'Fight'),
    { label: toll ? `Escape: lose ${formatBerry(toll)}` : tuned('escapeLabel', 'Escape'), action: () => escapeHunt(ship, toll) },
  ];
  if (chance < .5) buttons.reverse();          // der vernünftige Knopf steht vorne
  ask({
    title: `The ${ship.name} are after you!`,
    text: `They want the ${formatBerry(bountyOf(game.crew.members[0]))} on your head. Your crew has ${crewAtk().toLocaleString('en-US')} ATK, theirs has ${atk.toLocaleString('en-US')}. ${chanceText(Math.round(chance * 100))} `
      + `${tuned('huntText', '', ship)}${lootText(ship)}${lossWarning(ship, chance)}`,
    content: threatBox(ship)[0],
    buttons: tuned('huntButtons', buttons, ship),
    mustChoose: true,
  });
  if (threatOf(ship)) playSound('threat', .5);
}
function escapeHunt(ship, toll) {
  removeShip(ship);
  game.berry -= toll;
  showToast(toll ? `You got away, but lost ${formatBerry(toll)}.` : 'You got away!');
  afterDeal();
}

// ---------- Überfall: Sound und zuschnappende Balken, erst danach öffnet sich das Fenster ----------
let encounter = null;                // { at, open, opened }
function startEncounter(sound, open, now) {
  releaseKeys();
  playSound(sound);
  encounter = { at: now, open, opened: 0 };
}
const inEncounter = () => !!encounter && !encounter.opened;
function runEncounter(now) {
  if (!encounter) return;
  if (!encounter.opened && now - encounter.at >= ENCOUNTER_MS && !$('dialog').open) {
    encounter.opened = now;
    encounter.open();
  } else if (encounter.opened && now - encounter.opened > 300) encounter = null;
}
function drawEncounter(now) {
  if (!encounter || calmMotion.matches) return;
  const { width, height } = canvas, rows = 12, h = Math.ceil(height / rows);
  const t = Math.max(0, Math.min(1, (now - encounter.at) / (ENCOUNTER_MS * .8)));
  ctx.globalAlpha = encounter.opened ? Math.max(0, 1 - (now - encounter.opened) / 300) : 1;
  for (let r = 0; r < rows; r++) {
    const w = Math.ceil(width * Math.max(0, Math.min(1, t * 1.6 - r / rows * .6)) ** 2 / 16) * 16;
    ctx.fillStyle = r % 2 ? '#0b1d36' : '#071326';
    ctx.fillRect(r % 2 ? width - w : 0, r * h, w, h);
  }
  ctx.globalAlpha = 1;
}
