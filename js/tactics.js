// ---------- Kampf Runde für Runde ----------
// Jede Runde wählen beide Seiten einen Zug: Kanonen schlagen Entern, Entern schlägt Deckung, Deckung schlägt Kanonen.
// Der Ausguck sagt vorher, was der Gegner wohl vorhat. Dazu kommen besondere Züge der Crew, sie kosten Spirit.
// Das Verhältnis der ATK entscheidet weiterhin am meisten: wer nur dem Ausguck folgt, gewinnt etwa so oft wie im schnellen Kampf.
const MOVES = {
  cannons: { name: 'Cannons', beats: 'board', plan: 'fire all cannons', text: 'beat boarding' },
  board: { name: 'Board', beats: 'cover', plan: 'board your ship', text: 'beats cover' },
  cover: { name: 'Take cover', beats: 'cannons', plan: 'take cover and wait', text: 'beats cannons' },
};
const MOVE_LIST = Object.keys(MOVES);
// Schaden, den man austeilt und einsteckt, je nachdem, wer den besseren Zug hatte
const CLASH = { win: [1.35, .45], tie: [.85, .85], lose: [.45, 1.35], charge: [.8, 2.1], braced: [.5, .7] };
const ROUND_DAMAGE = 24;             // Schaden pro Runde bei gleich starken Gegnern, jede Seite hat 100
const ROUND_LUCK = [.4, 1.6];
const HIT_MAX = 55, CHARGE_MAX = 80;      // mehr Schaden macht keine Runde, damit niemand mit dem ersten Treffer untergeht
const POWER_EXPONENT = .7;           // wie stark das Verhältnis der ATK den Schaden verändert
const FOE_EDGE = 1.4;                // gleicht aus, dass der Spieler den Ausguck und seine Crew hat
const SPECIAL_EDGE = .06;            // je mitgenommenem besonderen Zug, denn der schnelle Kampf kennt keine. Steht in der Auswahl und im Kampf.
const edgeText = count => `With ${count} special ${count === 1 ? 'move' : 'moves'}, they hit ${Math.round(SPECIAL_EDGE * count * 100)}% harder.`;
const LOOKOUT = .55, OBSERVATION = .7;      // so oft hat der Ausguck recht, mit Observation Haki öfter
const SPIRIT_START = 1, SPIRIT_MAX = 4;
const CHARGE_ROUNDS = [3, 7, 11];    // in diesen Runden holen starke Captains zu einem großen Schlag aus
const SENDER_MAX = 15, POISON = 9, POISON_ROUNDS = 3, UNSINKABLE_FROM = 20, RHYTHM_POWER = 1.3;      // Zahlen für die Gaben der Legenden
const GIFT_EDGE = .02;               // je weiterer Gabe nach der ersten, sonst wären viele zusammen zu stark
const giftEdge = gifts => GIFT_EDGE * Math.max(0, Object.keys(gifts).length - 1);
const giftText = gifts => giftEdge(gifts) ? ` With ${Object.keys(gifts).length} gifts of your legends, they hit another ${Math.round(giftEdge(gifts) * 100)}% harder.` : '';
const RETREAT_COST = .2;             // Anteil des Geldes, den man beim Rückzug über Bord wirft
const MASTERFUL = 60, MASTERFUL_GAIN = 1.25;       // wer mit so viel Kraft gewinnt, lernt mehr

// Besondere Züge, je einmal pro Kampf. deal und take ersetzen die Werte aus CLASH, wenn sie angegeben sind.
const SPECIALS = {
  conqueror: { name: "Conqueror's Burst", cost: 2, deal: 1.3, take: 0, text: 'The enemies freeze in fear and cannot strike.', has: m => m.haki?.includes('conqueror') },
  armament: { name: 'Armored Strike', cost: 1, deal: 1.4, take: .8, text: 'A blackened fist breaks through everything.', has: m => m.haki?.includes('armament') },
  logia: { name: 'Elemental Form', cost: 1, deal: .8, take: 0, text: 'Attacks pass right through you this round.', has: m => m.fruit === 'logia' },
  zoan: { name: 'Beast Charge', cost: 1, deal: 1.7, take: 1, text: 'A wild charge that hits hard.', has: m => m.fruit === 'zoan' },
  paramecia: { name: 'Strange Trick', cost: 1, deal: .5, take: .3, next: 1.6, text: 'Confuses them, your next attack is much stronger.', has: m => m.fruit === 'paramecia' },
  weapon: { name: 'Finishing Blow', cost: 2, deal: 2, take: .8, text: 'The full power of a rare weapon.', has: m => m.weapon?.rare },
  doctor: { name: 'Patch Up', cost: 1, deal: 0, take: .6, heal: 30, text: 'Your Doctor restores 30 health.', has: m => m.role === 'doctor' },
  cook: { name: 'Battle Feast', cost: 1, deal: .5, take: .6, next: 1.3, heal: 12, text: 'A snack restores 12 health, your next attack is stronger.', has: m => m.role === 'cook' },
  shipwright: { name: 'Iron Hull', cost: 1, deal: .4, take: .2, heal: 8, text: 'Your Shipwright blocks almost everything and repairs 8 health.', has: m => m.role === 'shipwright' },
  archaeologist: { name: 'Weak Point', cost: 1, deal: .4, take: .7, next: 2, text: 'Your Archaeologist finds a weak point: your next attack counts double.', has: m => m.role === 'archaeologist' },
};
// Eigenheiten der vier Kaiser, in der Reihenfolge von EMPERORS
const EMPEROR_QUIRKS = [
  { text: 'Every clash she wins restores her strength.', drain: 8 },
  { text: 'He loves to board, and he hits hard when he does.', love: 'board', boardPower: 1.35 },
  { text: 'His thousand lanterns blind your lookout.', blind: .38 },
  { text: 'His fire grows hotter every round.', grow: .1 },
];

// ---------- Regeln, ohne Anzeige: so lassen sie sich auch simulieren ----------
// effects, news, omen und autos gehören zu den Teufelsfrüchten (js/powers.js)
// threat: Eigenheit des Gegners aus THREATS (js/threats.js) · broken: für den ganzen Kampf aufgehoben · opened: nur für den nächsten Angriff
// charges: eigene Runden für den großen Schlag statt CHARGE_ROUNDS
// start: Stand, mit dem der Kampf beginnt (js/bustercall.js). Steht auch schon ein plan darin, geht es mitten in dieser Runde weiter.
// gifts: was besondere Leute an Bord im Kampf bewirken, siehe LEGENDS (js/legends.js) und playRound · foeHealth: mit so viel fängt der Gegner an
function newFight({ ours, theirs, love, charger = null, quirk = {}, observation = false, specials = 0, threat = null, gifts = {}, foeHealth = 100, start = null, ...extra }) {
  const fight = { ...extra, effects: [], news: [], gifts, later: null, past: null, rhythm: [], still: false, poison: 0, saved: false, fed: false, us: 100, foe: foeHealth, round: 0, spirit: SPIRIT_START + (gifts.spirit || 0) + (extra.galley || 0), next: 1, used: [], power: (ours / theirs) ** POWER_EXPONENT, love: quirk.love || love, charger, quirk, observation, threat, broken: false, opened: false, edge: FOE_EDGE * (1 + SPECIAL_EDGE * specials) * (1 + giftEdge(gifts)) };
  if (start) Object.assign(fight, start);
  if (!start?.plan) planRound(fight);
  return fight;
}
const specialCost = (fight, id) => SPECIALS[id].cost + (fight.threat?.dearer?.includes(id) ? 1 : 0);
const chargesIn = (fight, round) => !!fight.charger && (fight.charges || CHARGE_ROUNDS).includes(round);
const isSoft = fight => !!fight.threat?.soft && !fight.broken && !fight.opened;      // schluckt gerade einen Teil der normalen Angriffe
// Zug des Gegners für die nächste Runde und was der Ausguck davon meldet
function planRound(fight) {
  fight.round++;
  const { quirk, gifts } = fight, roll = () => Math.random() < .3 && fight.love ? fight.love : pick(MOVE_LIST);
  const report = plan => Math.random() < fight.trust ? plan : pick(MOVE_LIST.filter(move => move !== plan));
  fight.charging = chargesIn(fight, fight.round);
  fight.plan = fight.later?.plan || roll();
  fight.trust = (quirk.blind ? (fight.observation ? LOOKOUT : quirk.blind) : fight.observation ? OBSERVATION : LOOKOUT) + (gifts.sharp || 0);
  fight.hint = report(fight.plan);
  emit('planned', fight);              // Früchte können den Plan ändern oder aufdecken
  if (!gifts.foresight || tuned('laterHidden', false, fight)) { fight.later = null; return; }
  // Der Ausguck sieht auch schon die Runde danach. Züge und Schläge, die eine Frucht erzwingt oder verhindert, stehen schon fest.
  const forced = fight.force?.[0], plan = forced ? (forced === 'love' ? fight.love : forced) : roll();
  const charging = chargesIn(fight, fight.round + 1) && !fight.steal && !(fight.lull && forced);
  fight.later = { plan, hint: forced ? plan : report(plan), charging };
}
// move: ein Zug aus MOVES oder ein Schlüssel aus SPECIALS. Gibt zurück, was passiert ist.
function playRound(fight, move) {
  const { gifts } = fight, notes = [];         // notes: ids der Gaben, die in dieser Runde gewirkt haben
  if (gifts.rewind) fight.past = { ...fight, past: null, used: [...fight.used], effects: fight.effects.map(e => ({ ...e })), ...(fight.force && { force: [...fight.force] }) };
  const special = SPECIALS[move], { quirk, threat } = fight, soft = !special && isSoft(fight), luck = () => ROUND_LUCK[0] + (ROUND_LUCK[1] - ROUND_LUCK[0]) * Math.random();
  fight.news = [];
  let result = special ? 'special' : fight.charging ? (move === 'cover' ? 'braced' : 'charge') : tuned('clash', MOVES[move].beats === fight.plan ? 'win' : MOVES[fight.plan].beats === move ? 'lose' : 'tie', fight, move);
  if (gifts.stillness && result === 'tie' && (fight.still = !fight.still)) { result = 'win'; notes.push('stillness'); }
  if (gifts.heavy && result === 'lose' && move === 'board') { result = 'tie'; notes.push('heavy'); }      // danach, sonst würde Raizen auch daraus einen Sieg machen
  let [deal, take] = tuned('moveValues', special ? [special.deal, special.take] : CLASH[result], fight, move);
  if (special && fight.charging && take > 0) take *= 1.5;
  if (special) { fight.spirit -= specialCost(fight, move); fight.used.push(move); }
  else if (result === 'win' || result === 'braced') fight.spirit = Math.min(SPIRIT_MAX, fight.spirit + 1);
  if (gifts.rhythm && !special) {      // jeder Wechsel trifft härter, drei verschiedene hintereinander geben Spirit
    if (fight.rhythm.length && fight.rhythm.at(-1) !== move) { deal *= RHYTHM_POWER; notes.push('beat'); }
    fight.rhythm = [...fight.rhythm, move].slice(-3);
    if (new Set(fight.rhythm).size === 3) { fight.rhythm = [move]; fight.spirit = Math.min(SPIRIT_MAX, fight.spirit + 2); notes.push('rhythm'); }
  }
  if (deal >= .45) { deal *= fight.next; fight.next = 1; fight.opened = false; }      // die Verstärkung wartet auf einen echten Angriff
  if (soft) deal *= 1 - threat.soft;
  if (threat?.breaks?.includes(move)) fight.broken = true;
  if (threat?.opens?.includes(move)) fight.opened = true;
  if (special?.next) fight.next = special.next;
  let foePower = fight.edge * (1 + (quirk.grow || 0) * (fight.round - 1));
  if (quirk.boardPower && fight.plan === 'board' && !fight.charging) foePower *= quirk.boardPower;
  const most = fight.charging ? CHARGE_MAX : HIT_MAX;
  let dealt = Math.min(special ? 100 : HIT_MAX, Math.round(ROUND_DAMAGE * deal * fight.power * luck())), taken = Math.min(most, Math.round(ROUND_DAMAGE * take * foePower / fight.power * luck()));
  let healed = Math.min(100 - fight.us, special?.heal || 0);
  if (gifts.sender && result === 'braced') { dealt += Math.min(SENDER_MAX, Math.round(ROUND_DAMAGE * CLASH.charge[1] * foePower / fight.power * luck() / 2)); notes.push('sender'); }
  if (fight.poison) { fight.poison--; dealt += POISON; notes.push('poison'); }
  if (gifts.poison && move === 'cover' && ['win', 'braced'].includes(result)) { fight.poison = POISON_ROUNDS; notes.push('poisoned'); }
  ({ dealt, taken, healed } = tuned('hit', { dealt, taken, healed }, fight, move, result));
  fight.foe = Math.max(0, fight.foe - dealt);
  // Wer den Gegner in derselben Runde besiegt, geht selbst nicht mehr unter
  const before = fight.us;
  fight.us = Math.max(fight.foe ? 0 : 1, fight.us + healed - taken);
  if (gifts.unsinkable && !fight.us && !fight.saved && before >= UNSINKABLE_FROM) { fight.us = 1; fight.saved = true; notes.push('unsinkable'); }
  if (gifts.snack && fight.us && fight.us < 50 && !fight.fed) { fight.us += gifts.snack; healed += gifts.snack; fight.fed = true; notes.push('snack'); }
  if (quirk.drain && fight.foe && result === 'lose' && !fight.effects.some(e => e.noHeal)) fight.foe = Math.min(100, fight.foe + quirk.drain);
  const report = { result, move, plan: fight.plan, charging: fight.charging, dealt, taken, healed, notes };
  if (fight.us && fight.foe) planRound(fight);
  emit('played', fight);
  return { ...report, news: fight.news };
}
// Macht die letzte Runde ungeschehen: einmal pro Kampf. Den Plan des Gegners kennt man jetzt.
const canRewind = fight => !!fight.gifts.rewind && !!fight.past;
function rewindRound(fight) {
  const { plan } = fight.past;
  for (const key of Object.keys(fight)) if (!(key in fight.past)) delete fight[key];      // was erst in dieser Runde dazukam, etwa durch eine Frucht
  Object.assign(fight, fight.past, { past: null, gifts: { ...fight.gifts, rewind: false }, hint: plan, trust: 1 });
  emit('rewound', fight);
}

// ---------- Anzeige ----------
const canCommand = place => battleChance(place) < 1;       // wer sowieso sicher gewinnt, braucht keine Runden
tune('fightButtons', (buttons, place) => canCommand(place)
  ? [{ label: 'Fight round by round', action: () => commandBattle(place) }, { ...buttons[0], label: 'Quick battle' }]
  : buttons);

const retreatCost = place => tuned('retreatCost', RETREAT_COST, place);
const rematchNow = place => !!place.own || !!place.lord || tuned('rematchNow', false);      // darf man nach einem Rückzug gleich wieder angreifen?
const fightLoves = enemy => MOVE_LIST[hashText(enemy.name) % MOVE_LIST.length];        // jede Bande hat einen Lieblingszug
const specialName = (id, who) => id === 'weapon' ? who.weapon.name : SPECIALS[id].name;
// picks: die mitgenommenen besonderen Züge, ohne Angabe wählt der Spieler sie vorher aus
function commandBattle(place, picks) {
  if (!picks) return chooseMoves(place, chosen => tuned('fightStart', () => commandBattle(place, chosen), place)());
  const enemy = piratesAt(place), captain = enemy.crew[0], crew = fighters();
  const emperor = isEmperor(place) ? EMPERORS.findIndex(e => e.name === captain.name) : -1;
  const fight = newFight(tuned('fight', {
    ours: attackAtk(place), theirs: defenseAtk(place), love: fightLoves(enemy),
    charger: captain.haki?.length || captain.fruit || captain.weapon?.rare || emperor >= 0 ? captain.name : null,
    quirk: EMPEROR_QUIRKS[emperor] || {}, observation: crew.some(m => m.haki?.includes('observation')), specials: picks.length, threat: threatOf(place),
  }, place, picks));
  const view = element('div', 'battle tactics'), scene = battleScene(place);
  const bars = element('div', 'battleSides'), threat = element('p', 'threatNow'), notes = element('p', 'fightNotes'), report = element('p', 'report'), lookout = element('p', 'lookout');
  const moves = element('div', 'moves'), specials = element('div', 'specials'), foot = element('div', 'fightFoot');
  const sides = [[game.crew.name, attackAtk(place), 'us'], [enemy.name, defenseAtk(place), 'foe']].map(([name, atk, side]) => {
    const box = element('div'), bar = element('div', `health ${side}`), fill = element('div'), value = element('span');
    bar.append(fill, value);
    box.append(element('div', '', name), bar, element('div', 'label', `${atk.toLocaleString('en-US')} ATK`));
    bars.append(box);
    return { side, fill, value };
  });
  view.append(scene.canvas, bars, ...(fight.threat ? [threat] : []), notes, report, lookout, moves, specials, foot);
  report.textContent = `${place.plans ? `Cannons beat ${place.plans.board[2]}, boarding beats ${place.plans.cover[2]}, cover beats ${place.plans.cannons[2]}.` : 'Cannons beat boarding, boarding beats cover, cover beats cannons.'}${fight.quirk.text ? ` ${captain.name}: ${fight.quirk.text}` : ''}`;
  report.setAttribute('role', 'status');

  // Szene: läuft durch, solange das Fenster diesen Kampf zeigt
  const started = performance.now(), calm = calmMotion.matches;
  let action = null, busy = false, over = null, floats = [], lastMove = 0;
  const clock = () => (performance.now() - started) / BATTLE_MS;
  (function frame() {
    if (!view.isConnected && performance.now() - started > 500 || over?.done) return;
    const t = calm ? .3 : clock(), come = calm ? 1 : 1 - (1 - Math.min(1, t / .25)) ** 2;
    const age = action ? (t - action.at) / action.length : 1, lunge = age < 1 ? Math.sin(Math.max(0, age) * Math.PI) : 0;
    const end = over ? Math.min(1, calm ? 1 : (t - over.at) / .3) : 0;
    scene.paint(t, { come, end, won: over?.won, shots: action?.shots || [], ourPush: action?.ourPush ? lunge * 34 : 0, foePush: action?.foePush ? lunge * 34 : 0,
      foeDive: action?.foeDive ? lunge * .55 : 0, effect: action?.effect, effectAge: !action ? 1 : calm ? .5 : (t - action.at) / action.effect.length, foeState: { calmed: !!fight.threat?.soft && !isSoft(fight), charging: fight.charging && !busy && !over } });
    drawFloats(t);
    if (over && end >= 1) { over.done = true; over.finish(); return; }
    requestAnimationFrame(frame);
  })();
  function drawFloats(t) {
    const { g } = scene;
    g.font = 'bold 15px Consolas, monospace';
    g.textAlign = 'center';
    for (const { at, text, x, color } of floats) {
      const age = (t - at) / .45;
      if (age < 0 || age > 1) continue;
      g.globalAlpha = Math.min(1, (1 - age) * 2);
      g.fillStyle = '#0a1626';
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(text, x + dx, 44 - age * 22 + dy);
      g.fillStyle = color;
      g.fillText(text, x, 44 - age * 22);
    }
    g.globalAlpha = 1;
  }

  function act(move) {
    if (busy || over) return;
    busy = true;
    lastMove = Math.max(0, MOVE_LIST.indexOf(move));
    const soft = isSoft(fight), r = playRound(fight, move), t = clock(), special = SPECIALS[move], ourShots = move === 'cannons', foeShots = r.plan === 'cannons' && !r.charging;
    const volley = (ours, count, hits) => Array.from({ length: count }, (_, n) => ({ at: t + .02 + n * .035 + (ours ? 0 : .02), ours, miss: n >= hits }));
    action = {
      at: t, length: .3, ourPush: move === 'board' || move === 'zoan', foePush: r.plan === 'board' && !r.charging && place.crew, foeDive: !!place.art && r.plan === 'cover' && !r.charging,
      effect: roundEffect(r, special && crew.find(special.has), { place, soft, threat: fight.threat }),
      shots: [...(special?.deal > .5 ? [{ at: t + .13, ours: true, unseen: true }] : []), ...(r.charging && r.taken ? [{ at: t + .06, ours: false, unseen: true }] : []), ...(ourShots ? volley(true, 4, r.dealt > ROUND_DAMAGE ? 4 : r.dealt > 8 ? 2 : 1) : []), ...(foeShots && r.taken ? volley(false, 4, r.taken > ROUND_DAMAGE ? 4 : 2) : [])],
    };
    const float = (text, x, color) => floats.push({ at: t + .1, text, x, color });
    if (r.dealt) float(`-${r.dealt}`, 296, '#ffe14d');
    if (r.taken) float(`-${r.taken}`, 90, '#ff8a7a');
    if (r.healed) float(`+${r.healed}`, 60, '#7dff9a');
    playRoundSound(r);
    report.className = `report ${{ win: 'win', braced: 'win', lose: 'loss', charge: 'loss' }[r.result] || ''}`;
    report.textContent = [describeRound(r, captain, place.plans), ...tuned('giftNotes', [], r.notes), ...r.news].join(' ');
    draw();
    const wait = calm ? 0 : fight.us && fight.foe ? 520 : 900;
    setTimeout(() => {
      if (!view.isConnected) return;
      busy = false;
      if (fight.us && fight.foe && fight.charging) playSound('gather');
      if (fight.us && fight.foe) return draw(true);
      finish(!fight.foe);
    }, wait);
  }
  function finish(won) {
    over = { won, at: clock(), finish: () => {
      const masterful = won && fight.us >= MASTERFUL;
      for (const box of [threat, notes, report, lookout, moves, specials, foot]) box.remove();
      if (masterful) view.append(element('p', 'win masterful', `Masterful victory! Your crew learns ${Math.round((MASTERFUL_GAIN - 1) * 100)}% more.`));
      emit('commanded', { place, won, health: fight.us, rounds: fight.round, picks: place.halfway ? [] : picks, used: fight.used, view });
      endBattle(place, won, view, masterful ? MASTERFUL_GAIN : 1);
      // Wer gerade noch einen Zug gedrückt hat, soll das Ergebnis nicht aus Versehen wegklicken
      const buttons = [...$('dialogButtons').children].filter(b => !b.disabled);
      for (const b of buttons) b.disabled = true;
      setTimeout(() => { for (const b of buttons) b.disabled = false; if (buttons[0]?.isConnected) buttons[0].focus({ preventScroll: true }); }, 450);
    } };
  }
  // Rückzug: kostet einen Teil des Geldes, aber niemanden das Leben
  function retreat() {
    if (busy || over) return;
    busy = true;
    delete game.fighting;
    playSound('cannons');
    const lost = Math.floor(game.berry * retreatCost(place));
    over = { won: false, done: true };
    game.berry -= lost;
    enemy.berry += lost;
    if (!rematchNow(place)) enemy.lostAtk = fullCrewAtk();      // das eigene Gebiet darf man gleich wieder verteidigen
    if (place.hunter) removeShip(place);
    emit('retreat', { place, enemy, health: fight.foe });
    afterDeal();
    const again = canRematch(enemy);
    ask({ title: 'You got away', text: `Your ship is battered, but everybody is alive.${lost ? ` ${place.lord ? '' : 'The '}${enemy.name} took ${formatBerry(lost)} you threw overboard.` : ''}${place.own || place.hunter ? '' : place.lord ? lordRetreatText(place) : again ? tuned('retreatText', '', enemy) : ' They only fight you again once your crew is stronger.'}`, buttons: [{ label: 'Continue' }], mustChoose: true });
  }

  function draw(focus) {
    for (const { side, fill, value } of sides) {
      fill.style.width = fight[side] + '%';
      value.textContent = `${fight[side]} / 100`;
    }
    if (fight.threat) {
      const calmed = fight.threat.soft && !isSoft(fight);
      threat.className = `threatNow ${calmed || fight.threat.gone ? 'win' : ''}`;
      threat.textContent = `${fight.threat.name}: ${calmed ? (fight.broken ? 'broken! Your attacks hit with full force.' : 'open! Your next attack hits with full force.') : fight.threat.short}`;
      threat.prepend(...pictureOf(fight.threat.id));
    }
    const texts = tuned('fightNotes', [], fight);
    notes.hidden = !texts.length && !picks.some(id => SPECIALS[id].power);      // sonst springen die Knöpfe
    notes.textContent = texts.length ? `Active: ${texts.join(' · ')}` : '';
    const playing = !busy && !over && fight.us > 0 && fight.foe > 0;
    if (!busy) {
      lookout.replaceChildren(element('b', '', `Round ${fight.round}. `), fight.charging
        ? element('span', 'loss', `${fight.charger} gathers strength for a huge attack! Take cover!`)
        : `${fight.quirk.blind ? 'Your lookout squints: maybe they will' : fight.observation ? 'Your Observation Haki senses that they will' : 'Your lookout thinks they will'} ${place.plans ? place.plans[fight.hint][0] : MOVES[fight.hint].plan} (${Math.round(fight.trust * 100)}% sure).`, ...(fight.later ? [element('span', 'later', ` ${tuned('laterText', 'After that')}: ${fight.later.charging ? 'a huge attack' : `maybe ${place.plans ? place.plans[fight.later.hint][0] : MOVES[fight.later.hint].plan}`}.`)] : []));
    }
    moves.replaceChildren(...MOVE_LIST.map((move, n) => {
      const b = button('', playing, () => act(move));
      b.append(titled(moveIcon(move), element('b', '', MOVES[move].name)),
        element('span', '', place.plans ? `${move === 'cannons' ? 'beat' : 'beats'} ${place.plans[MOVES[move].beats][2]}` : MOVES[move].text));
      b.title = `Key ${n + 1}`;
      return b;
    }));
    const own = Object.keys(SPECIALS).filter(id => picks.includes(id)).map(id => ({ id, who: crew.find(SPECIALS[id].has) })).filter(s => s.who);
    specials.replaceChildren(...(own.length ? [element('div', 'label', `Spirit ${'●'.repeat(fight.spirit)}${'○'.repeat(SPIRIT_MAX - fight.spirit)}  Win a clash to gain spirit for special moves.`)] : []),
      ...own.map(({ id, who }) => {
        const { text, auto, power } = SPECIALS[id], cost = specialCost(fight, id), used = fight.used.includes(id);
        const b = button(`${specialName(id, who)} ${auto ? '(automatic)' : '●'.repeat(cost)}`, playing && !auto && !used && fight.spirit >= cost, () => act(id));
        b.prepend(moveIcon(id) || (power ? fruitIcon(POWERS[power].type, 16, power) : ''));
        b.title = `${who.name}: ${text}${used ? ' Already used in this fight.' : !auto && fight.spirit < cost ? ` You need ${cost} spirit.` : ''}`;
        if (used) b.classList.add('used');
        return b;
      }));
    if (own.length) specials.firstChild.title = edgeText(picks.length) + giftText(fight.gifts);
    const away = button('Retreat', playing && fight.round > 1, retreat);
    away.title = 'Everybody survives a retreat.';
    foot.replaceChildren(...(place.noRetreat ? [] : [away, element('span', 'label', `${fight.round > 1 ? '' : 'From round 2 on. '}Everybody lives, but you lose ${Math.round(retreatCost(place) * 100)}% of your Berry${rematchNow(place) || place.hunter ? '' : ' and need a stronger crew to try again'}.`)]));
    foot.prepend(...tuned('fightFoot', [], fight, playing, () => { rewindRound(fight); playSound('magic'); report.className = 'report win'; report.textContent = `Round ${fight.round} never happened. This time, you know what they will do.`; draw(true); }));
    if (focus && playing && !view.contains(document.activeElement)) moves.children[lastMove].focus({ preventScroll: true });
  }
  view.addEventListener('keydown', e => keys(e));
  const keys = e => {
    const move = MOVE_LIST['123'.indexOf(e.key)];
    if (!e.repeat && move && e.key.length === 1) act(move);
  };
  commandKeys = e => { if (view.isConnected && !view.contains(e.target)) keys(e); };
  draw();
  playSound('danger');
  if (!place.noRetreat) { game.fighting = enemy.name; unsaved = true; }
  ask({ title: place.title || 'Battle!', content: view, buttons: [], mustChoose: true });
  moves.firstChild.focus({ preventScroll: true });
}
// Wer die Seite mitten im Kampf schließt, hat sich zurückgezogen. game.fighting ist der Name des Gegners.
on('start', () => {
  if (!game.fighting) return;
  const place = [...game.ships, ...game.islands].find(p => piratesAt(p)?.name === game.fighting), lost = Math.floor(game.berry * retreatCost(place));
  emit('leftFight', game.fighting);
  delete game.fighting;
  if (!place) return;
  game.berry -= lost;
  piratesAt(place).berry += lost;
  if (!rematchNow(place)) piratesAt(place).lostAtk = fullCrewAtk();
  if (place.hunter) removeShip(place);
  if (shownPlace) showPlace(shownPlace);      // das Fenster links war schon offen und kennt den Rückzug noch nicht
  updateHud();
  showToast(`You left in the middle of a fight, so it counts as a retreat.${lost ? ` It cost you ${formatBerry(lost)}.` : ''}`, 7000);
});
let commandKeys = null;              // Tasten 1 bis 3, auch wenn gerade kein Knopf den Fokus hat
addEventListener('keydown', e => commandKeys?.(e));
// Wer Enter gedrückt hält, soll nicht denselben Knopf immer wieder drücken, weder in Fenstern noch beim Einkaufen
addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }, true);

// plans: eigene Worte für die Züge von Gegnern, die kein Schiff haben: { zug: ['wird es tun', 'hat es getan', 'das Tun'] }
function describeRound({ result, move, plan, taken, charging }, captain, plans) {
  const theirs = plans ? plans[plan][1] : { cannons: 'fired their cannons', board: 'tried to board you', cover: 'took cover' }[plan];
  if (result === 'special') return `${SPECIALS[move].text}${charging && taken ? ` ${captain.name} strikes back hard!` : ''}`;
  if (result === 'charge') return `${captain.name} lands a crushing blow!`;
  if (result === 'braced') return `You braced yourselves, and ${captain.name}'s huge attack did little harm.`;
  const ours = { cannons: 'fired your cannons', board: 'tried to board', cover: 'took cover' }[move];
  if (result === 'tie') return `${plans || plan !== move ? `They ${theirs} while you ${ours}` : `Both of you ${ours}`}. Nobody has the upper hand.`;
  const won = { cannons: 'Your cannons caught them in the open!', board: plans ? 'You jumped on their back!' : 'You stormed their deck!', cover: 'Their shots hit nothing, and you fired back!' }[move];
  const lost = { cannons: `your cannons hit nothing but ${plans ? 'water' : 'wood'}.`, board: plans ? 'it swept your boats away!' : 'they shot at you on your way over!', cover: 'they overran you!' }[move];
  return result === 'win' ? `They ${theirs}. ${won}` : `They ${theirs}: ${lost}`;
}
