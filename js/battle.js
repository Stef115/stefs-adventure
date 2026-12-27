// ---------- Kampf gegen Piraten: auf einem fremden Schiff oder einer eingenommenen Insel ----------
// place ist das Schiff oder die Insel auf der Karte, enemy die Piraten dort
const piratesAt = place => place && (place.crew ? place : place.enemy);
// ATK der Piraten im Kampf: auf ihrer Insel mit Heimvorteil, auf dem Schiff ohne
const defenseAtk = place => Math.round(sumAtk(piratesAt(place).crew) * (place.crew ? 1 : 1 + HOME_ADVANTAGE));
// Nach einer Niederlage geht es erst weiter, wenn die eigene Crew stärker geworden ist
function canBattle(place) {
  const enemy = piratesAt(place);
  return !!enemy && (enemy.lostAtk === undefined || crewAtk() > enemy.lostAtk);
}

// Gewinnchance: ATK der ganzen Crew gegen die der Gegner, nie ganz sicher und nie ganz aussichtslos
function winChance(theirAtk) {
  const [min, max] = WIN_CHANCE_LIMITS;
  return Math.max(min, Math.min(max, 1 / (1 + (theirAtk / crewAtk()) ** FIGHT_EXPONENT)));
}

function askForBattle(place) {
  releaseKeys();
  const enemy = piratesAt(place), atk = defenseAtk(place), chance = Math.round(winChance(atk) * 100);
  ask({
    title: place.crew ? `Attack the ${enemy.name}?` : `Free ${place.name}?`,
    text: (place.crew ? '' : `The ${enemy.name} have taken this island. `)
      + `Your crew has ${crewAtk()} ATK, theirs has ${atk}${place.crew ? '' : ' with their home advantage'}. Your chance to win is ${chance}%. `
      + `Win and you take their ${formatBerry(enemy.berry)}. Lose and they take all your Berry${game.crew.members.length > 1 ? ', and one of your crew may die' : ''}.`,
    buttons: [{ label: 'Yes, attack', action: () => startBattle(place) }, { label: 'No, leave them' }],
  });
}

function startBattle(place) {
  const enemy = piratesAt(place);
  const won = Math.random() < winChance(defenseAtk(place));
  const { view, draw } = battleView(place);
  playSound('battle');
  ask({ title: 'Battle!', content: view, buttons: [], mustChoose: true });
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : BATTLE_MS;
  const start = performance.now();
  (function frame() {
    const t = duration ? Math.min(1, (performance.now() - start) / duration) : 1;
    draw(t, won);
    if (t < 1) requestAnimationFrame(frame);
    else if (won) winBattle(place, view);
    else loseBattle(enemy, view);
  })();
}

// Beide ATK zählen hoch, dann schwankt der Balken hin und her, bis eine Seite ihn ganz füllt
function battleView(place) {
  const enemy = piratesAt(place);
  const view = element('div', 'battle');
  const sides = element('div', 'battleSides');
  const numbers = [
    [game.crew.name, crewAtk(), 'Total ATK'],
    [enemy.name, defenseAtk(place), place.crew ? 'Total ATK' : 'ATK at home'],
  ].map(([name, atk, label]) => {
    const side = element('div'), number = element('div', 'battleAtk', '0');
    side.append(element('div', '', name), number, element('div', 'label', label));
    sides.append(side);
    return { number, atk };
  });
  const bar = element('div', 'battleBar'), ours = element('div');
  bar.append(ours);
  view.append(sides, bar);

  function draw(t, won) {
    const count = Math.min(1, t / .4);
    for (const { number, atk } of numbers) number.textContent = Math.round(atk * count);
    const clash = Math.max(0, Math.min(1, (t - .4) / .4)), end = Math.max(0, (t - .8) / .2);
    const swing = 50 + Math.sin(clash * Math.PI * 5) * 30 * Math.sin(clash * Math.PI);
    ours.style.width = swing + ((won ? 100 : 0) - swing) * end + '%';
  }
  return { view, draw };
}

// Nach einer Niederlage stirbt manchmal ein zufälliges Mitglied, aber nie der Captain (members[0])
function loseMember() {
  const mates = game.crew.members.slice(1);
  if (!mates.length || Math.random() >= DEATH_CHANCE) return null;
  const dead = pick(mates);
  game.crew.members = game.crew.members.filter(member => member !== dead);
  return dead;
}

function loseBattle(enemy, view) {
  playSound('lose');
  const lost = game.berry;
  enemy.berry += lost;            // wer sie später besiegt, holt sich alles zurück
  game.berry = 0;
  enemy.lostAtk = crewAtk();
  const dead = loseMember();
  afterDeal();
  view.prepend(element('div', 'battleResult loss', 'Loss'));
  if (dead) view.append(element('p', 'death', `${dead.name} died in the battle. You lose their ${fullAtk(dead)} ATK.`));
  ask({
    title: `The ${enemy.name} beat you`,
    text: lost ? `They took all your money: ${formatBerry(lost)}.` : 'You had no Berry left to lose.',
    content: view,
    mustChoose: true,
    buttons: [{ label: 'Continue' }],
  });
}

function winBattle(place, view) {
  playSound('win');
  const enemy = piratesAt(place);
  game.berry += enemy.berry;
  const gained = gainAtk(enemy.crew);
  if (place.crew) {              // besiegtes Schiff verschwindet von der Karte
    game.ships = game.ships.filter(s => s !== place);
    for (const [x, y] of shipTiles(place.x, place.y, SHIPS[place.level])) placeAt.delete(key(x, y));
    if (shownPlace === place) hidePlace();
  } else {                       // befreite Insel lässt sich ab jetzt nutzen
    delete place.enemy;
    markVisited(place);
    showPlace(place);
  }
  afterDeal();
  view.prepend(element('div', 'battleResult win', 'Win'));
  view.append(offerList(enemy.crew.filter(member => Math.random() < joinChance(fullAtk(member)))));
  ask({
    title: `You beat the ${enemy.name}`,
    text: `You took ${formatBerry(enemy.berry)} and your crew gained ${gained} ATK.${place.crew ? '' : ` ${place.name} is free again!`}`,
    content: view,
    mustChoose: true,
    buttons: [{ label: 'Continue' }],
  });
}

// Besiegte Piraten, die mitkommen wollen
function offerList(people) {
  const list = element('div', 'offers');
  const joined = new Set();
  function draw() {
    if (!people.length) return list.replaceChildren(element('p', '', 'Nobody wants to join your crew.'));
    const rows = people.map(person => {
      const row = element('ul', 'members'), li = memberRow(person, false);
      li.append(button(joined.has(person) ? 'Joined' : 'Join', !joined.has(person) && !crewIsFull(), () => {
        joined.add(person);
        addMember(person);
        afterDeal();
        draw();
      }));
      row.append(li);
      return row;
    });
    list.replaceChildren(element('p', '', 'They want to join your crew:'), ...rows);
    if (crewIsFull()) list.append(element('p', 'warning', 'Your crew is full.'));
  }
  draw();
  return list;
}
