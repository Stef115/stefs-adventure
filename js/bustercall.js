// ---------- Buster Call: wer eine der drei Marinefestungen angreift, ruft zehn Kriegsschiffe herbei ----------
// Die Festungen stehen auf offenem Wasser in der New World, denn die verlässt man nie wieder. Es sind keine Inseln: Divisions, Kaiser und Einkommen kennen sie nicht.
// Der Kampf hat drei Phasen. Health, Spirit und verbrauchte besondere Züge bleiben über alle drei. Jede Phase hat eine Gefahr, eine Division dort nimmt sie weg.
// Angefangen wird er immer vom Spieler. Eine Niederlage ist nie das Ende: alle leben, und das Berry liegt in der Festung, bis man sie nimmt. ATK gibt es nie.
// game.buster = { forts: [{ x, y, won, held, tries }], call }   forts in der Reihenfolge von BUSTER_FORTS · held: Berry, das dort eingeschlossen ist
//   call = null oder { fort, atk, plan: [Division je Phase oder null], picks, dish, phase, step, carry, now }   der laufende Buster Call, nach jeder Runde gespeichert
//     atk: Stärke der Flotte, gilt vom ersten bis zum letzten Schuss · step: 'intro', 'fight' oder 'between' · carry: Stand am Anfang der Phase · now: Stand in der Runde, siehe keepRound
const BUSTER_FORTS = [
  { name: 'Greywatch', chief: 'Commandant Hedda Vale', love: 'cannons', share: 55, least: 4000, fame: 200e6, prize: 'Marine hunters wait 50% longer before they come after you.' },
  { name: 'Stormgate', chief: 'Commandant Osric Thane', love: 'board', share: 65, least: 10000, fame: 400e6, prize: 'Your Divisions repair their ships twice as fast.' },
  { name: 'Whitehold', chief: 'Commandant Ione Marrack', love: 'cover', share: 80, least: 20000, fame: 800e6, prize: 'Your islands need 25% less ATK to be safe.' },
];
const FORT_HUNT_PAUSE = 1.5, FORT_REPAIR = .5, FORT_GUARD = .75;       // was die drei bewirken, in dieser Reihenfolge
const FORT_W = 3, FORT_H = 2;        // Größe auf der Karte in Tiles
const BUSTER_SHIPS = 10;             // jedes hat ein Zehntel der ATK
const BUSTER_BROADSIDES = [3, 6, 9, 12, 15, 18, 21, 24], RING_LOSS = 4, HULL_SOFT = .3;
// ships: Schiffe in dieser Phase · health: so viel haben sie zusammen · most: so viele hält eine Division höchstens auf · step: Anteil ihrer Health je aufgehaltenem Schiff
const BUSTER_PHASES = [
  { name: 'The battle line', ships: 4, health: 80, most: 2, step: 1 / 4, love: 'cannons', danger: 'Broadsides', text: 'A huge attack in round 3 and in every third round after that.', free: 'No huge attacks.' },
  { name: 'The ring', ships: 5, health: 90, most: 2, step: 1 / 5, love: 'board', danger: 'Surrounded', text: `You lose ${RING_LOSS} health in every round.`, free: 'The ring is broken: no extra damage.' },
  { name: 'The flagship', ships: 1, health: 90, most: 4, step: 1 / 10, love: null, danger: 'Iron hull', text: `Cannons, Board and Take cover deal ${HULL_SOFT * 100}% less damage until Armored Strike (Armament Haki) breaks it.`, free: 'The hull is cracked: your attacks hit with full force.' },
];
// Was der Commander dort zusätzlich kann, je Rolle wie in CALLINGS (js/commanders.js)
const BUSTER_CALLINGS = {
  fighter: { text: 'keeps one more ship busy' },
  doctor: { heal: 3, text: 'you restore 3 health every round' },
  shipwright: { guard: .85, text: 'you take 15% less damage' },
  cook: { spirit: 2, text: 'you start this phase with 2 more spirit' },
  archaeologist: { sharp: .15, text: 'your lookout is right 15% more often' },
};
const BUSTER_PATCH = 25, BUSTER_RALLY = 2;                       // zwischen den Phasen eins von beiden: Health oder Spirit
const BUSTER_TOLL = .2, BUSTER_LEAVE_TOLL = .1;                  // Anteil am Berry bei einer Niederlage und wenn man selbst abbricht
const BUSTER_TRIALS = 400;

const fortWon = n => !!game?.buster.forts[n]?.won;
const fortsWon = () => game.buster.forts.filter(f => f.won).length;
const busterIsKnown = () => seaAt(game.ship.x) === 1 && tileAt(game.ship) === GRAND || game.buster.forts.some(f => f.won || f.tries);
const fortTiles = ({ x, y }) => Array.from({ length: FORT_W * FORT_H }, (_, n) => [x + n % FORT_W, y + Math.floor(n / FORT_W)]);

// ---------- Spielstand ----------
// Je eine Festung im Westen, in der Mitte und im Osten der New World, mit Abstand zu allem, was dort schon steht
function placeForts({ islands, ships, ship }) {
  const x0 = SEA_START[1] + 14, wide = (FINAL_X - 10 - x0) / BUSTER_FORTS.length;
  const taken = [...islands.flatMap(islandTiles), ...ships.flatMap(s => shipTiles(s.x, s.y, SHIPS[s.level])), ...shipTiles(ship.x, ship.y, SHIPS[2])];
  return BUSTER_FORTS.map((_, n) => {
    for (let tries = 0; ; tries++) {
      const spot = { x: randInt(Math.round(x0 + n * wide), Math.round(x0 + (n + 1) * wide) - FORT_W - 3), y: randInt(CY - GRAND_HALF + 3, CY + GRAND_HALF - 4) }, gap = tries < 600 ? 2 : tries < 1200 ? 1 : 0;
      if (tries < 5000 && taken.some(([x, y]) => x >= spot.x - gap && x < spot.x + FORT_W + gap && y >= spot.y - gap && y < spot.y + FORT_H + gap)) continue;
      return { ...spot, won: false, held: 0, tries: 0 };
    }
  });
}
on('game', g => { g.buster ??= { forts: placeForts(g), call: null }; });
tune('blockedTiles', tiles => game ? [...tiles, ...game.buster.forts.flatMap(fortTiles)] : tiles);
saveChecks.push((g, { num, list, text }) => {
  const { forts, call } = g.buster || {}, whole = n => Number.isInteger(n) && n >= 0, health = n => whole(n) && n <= 100, moves = (l, most = 40) => list(l) && l.length <= most && l.every(id => Object.hasOwn(SPECIALS, id));
  const basic = move => Object.hasOwn(MOVES, move), flag = v => v === undefined || typeof v === 'boolean', count = n => n === undefined || num(n), carried = s => !!s && health(s.us) && (s.spirit === null || whole(s.spirit) && s.spirit <= SPIRIT_MAX) && moves(s.used) && flag(s.saved) && flag(s.fed) && flag(s.rewound) && count(s.plates);
  if (!list(forts) || forts.length !== BUSTER_FORTS.length || !forts.every(f => !!f && whole(f.x) && whole(f.y) && fortTiles(f).every(([x, y]) => inMap(x, y) && world[key(x, y)] === GRAND) && typeof f.won === 'boolean' && num(f.held) && whole(f.tries))) return false;
  if (call === null) return true;
  const { now } = call || {}, sent = list(call?.plan) ? call.plan.filter(n => n !== null) : [];
  if (!call || !forts[call.fort] || forts[call.fort].won || !num(call.atk) || call.atk < 1 || !BUSTER_PHASES[call.phase] || !['intro', 'fight', 'between'].includes(call.step) || !moves(call.picks, PICKS) || !(call.dish === null || text(call.dish) && Object.hasOwn(PEMA_DISHES, call.dish))) return false;
  if (!list(call.plan) || call.plan.length !== BUSTER_PHASES.length || new Set(sent).size !== sent.length || !sent.every(n => whole(n) && g.divisions[n]?.members.length) || !carried(call.carry)) return false;
  return now === null || carried(now) && now.spirit !== null && health(now.foe) && whole(now.round) && num(now.next) && num(now.poison) && num(now.trust) && basic(now.plan) && basic(now.hint) && list(now.rhythm) && now.rhythm.length <= 3 && now.rhythm.every(basic)
    && list(now.force) && now.force.length <= 5 && now.force.every(m => m === 'love' || basic(m)) && ['still', 'charging', 'broken', 'opened', 'lull', 'steal'].every(id => flag(now[id])) && count(now.sure) && (!now.later || basic(now.later.plan) && basic(now.later.hint) && typeof now.later.charging === 'boolean')
    && list(now.effects) && now.effects.length <= 40 && now.effects.every(e => !!e && num(e.left) && (e.master === undefined || e.master === true || basic(e.master)) && (!e.beats || Object.entries(e.beats).every(([m, l]) => basic(m) && list(l) && l.every(basic)))
      && Object.entries(e).every(([id, v]) => id === 'master' || id === 'beats' || Number.isFinite(v) || typeof v === 'boolean' || v === null));
});

// ---------- Regeln ----------
const fortAtk = n => Math.max(BUSTER_FORTS[n].least, Math.round(crewAtk() * BUSTER_FORTS[n].share / 100));
const shipOfFleet = atk => Math.ceil(atk / BUSTER_SHIPS);
// Wie eine Division in einer Phase hilft: busy = so viele Schiffe hält sie auf, 0 heißt zu schwach. roles: Rollen, die dort zählen.
function busterHelp(division, phase, atk) {
  const { most } = BUSTER_PHASES[phase], able = division ? Math.floor(divisionAtk(division) / shipOfFleet(atk)) : 0, roles = able ? callingsIn(division) : [];
  return { busy: Math.min(most, able && able + (roles.includes('fighter') ? 1 : 0)), roles, atk: division ? divisionAtk(division) : 0 };
}
const helpFrom = (help, what, none) => help.roles.map(role => BUSTER_CALLINGS[role][what]).find(v => v !== undefined) ?? none;
const phaseHealth = (phase, busy) => Math.round(BUSTER_PHASES[phase].health * (1 - BUSTER_PHASES[phase].step * busy));
const canFightCall = division => !!division && division.members.length > 0 && isOnGuard(division);

// Seastone hat hier jeder an Bord. Der eiserne Rumpf des Flaggschiffs kommt dazu, solange ihn niemand aufbricht.
function busterThreat(hull) {
  const hard = hull ? { soft: HULL_SOFT, breaks: ['armament'], opens: ['archaeologist'] } : {}, counters = own => own.filter(id => id === 'armament' || id === 'archaeologist');
  return { ...THREATS.seastone, ...hard, id: 'seastone', who: '', quick: 0, name: hull ? 'Iron hull and Seastone' : 'Seastone',
    ...(hull && { short: `The flagship's hull: Cannons, Board and Take cover deal ${HULL_SOFT * 100}% less damage. Devil Fruit moves cost 1 spirit more.`, counters, met: own => counters(own).length > 0,
      answer: own => `Save ${own.map(id => SPECIALS[id].name).join(' or ')} for the flagship.`, missing: 'You have no counter: send a Division against the flagship, or bring Armament Haki or an Archaeologist.' }) };
}
const hullIsWhole = ({ plan, atk }) => !busterHelp(game.divisions[plan[2]], 2, atk).busy;
// Der Gegner einer Phase, in der Form eines Schiffs. call wie game.buster.call, beim Ausprobieren ist es nur ein Entwurf.
function busterPlace(call, phase = call.phase) {
  const { x, y } = game.buster.forts[call.fort], { chief, love } = BUSTER_FORTS[call.fort], { name, danger, text } = BUSTER_PHASES[phase], help = busterHelp(game.divisions[call.plan[phase]], phase, call.atk);
  return { x, y, level: 2, title: `Buster Call: phase ${phase + 1} of 3`, name, faction: 'marines', berry: 0, crew: [{ name: phase === 2 ? chief : name, atk: call.atk, role: null, haki: [], fruit: null }], dread: true, noRetreat: true, halfway: phase < 2,
    health: phaseHealth(phase, help.busy), threat: busterThreat(phase === 2 && !help.busy), buster: phase, call, help, love: BUSTER_PHASES[phase].love || love, danger: help.busy ? '' : `${danger}: ${text}`, finish: (won, view) => endPhase(won, view) };
}
const freshCarry = () => ({ us: 100, spirit: null, used: [] });
// Was eine Phase an die nächste weitergibt. spirit null: der erste Kampf fängt an wie jeder andere.
const carryOn = fight => ({ us: Math.max(0, fight.us), spirit: fight.spirit, used: [...fight.used], saved: fight.saved, fed: fight.fed, plates: fight.plates || 0, rewound: 'rewind' in fight.gifts && !fight.gifts.rewind });
// Dazu alles, was mitten in einer Phase gilt. Unendlich gibt es in JSON nicht, deshalb wird daraus -1.
const keepRound = fight => ({ ...carryOn(fight), foe: fight.foe, round: fight.round, next: fight.next, poison: fight.poison, trust: fight.trust, plan: fight.plan, hint: fight.hint, rhythm: [...fight.rhythm], force: [...(fight.force || [])],
  still: !!fight.still, charging: !!fight.charging, broken: !!fight.broken, opened: !!fight.opened, lull: !!fight.lull, steal: !!fight.steal, sure: fight.sure || 0, later: fight.later && { ...fight.later }, effects: fight.effects.map(e => ({ ...e, left: e.left === Infinity ? 1e9 : e.left })) });
const roundBack = now => ({ ...now, used: [...now.used], force: [...now.force], rhythm: [...now.rhythm], effects: now.effects.map(e => ({ ...e, left: e.left >= 1e9 ? Infinity : e.left })) });

tune('fight', (setup, place) => {
  if (place.buster === undefined) return setup;
  const { call, help, buster: phase } = place, { carry, now } = call, free = help.busy > 0, start = { ...carry, used: [...carry.used], ...(now && roundBack(now)) };
  start.spirit ??= SPIRIT_START + (setup.gifts?.spirit || 0) + (setup.galley || 0);
  if (!now) start.spirit = Math.min(SPIRIT_MAX, start.spirit + helpFrom(help, 'spirit', 0));
  if (start.plates === undefined) delete start.plates;
  return { ...setup, love: place.love, foeHealth: place.health, charger: phase === 2 ? place.crew[0].name : phase === 0 && !free ? place.name : null, charges: phase === 0 ? BUSTER_BROADSIDES : undefined, start,
    gifts: carry.rewound || now?.rewound ? { ...setup.gifts, rewind: false } : setup.gifts, buster: phase, ring: phase === 1 && !free ? RING_LOSS : 0, busterGuard: helpFrom(help, 'guard', 1), busterHeal: helpFrom(help, 'heal', 0), busterSharp: helpFrom(help, 'sharp', 0) };
});
tune('moveValues', ([deal, take], fight) => [deal, take * (fight.busterGuard || 1)]);
tune('hit', (hit, fight) => {
  if (fight.ring) hit.taken += Math.min(fight.ring, Math.max(0, fight.us - hit.taken - 1));
  if (fight.busterHeal) hit.healed = Math.min(hit.healed + fight.busterHeal, 100 - fight.us + hit.taken);
  return hit;
});
on('planned', fight => {
  if (fight.buster === undefined) return;
  if (fight.busterSharp && fight.trust < .95) {
    if (fight.hint !== fight.plan && Math.random() < fight.busterSharp / (1 - fight.trust)) fight.hint = fight.plan;
    fight.trust = Math.min(.95, fight.trust + fight.busterSharp);
  }
  if (!fight.trial) keepNow(fight);
});
// Zu Beginn und nach jeder Runde liegt der Stand auf der Festplatte, auch nach der letzten. Wer neu lädt, macht genau dort weiter und gewinnt nichts dadurch.
function keepNow(fight) {
  game.buster.call.now = keepRound(fight);
  unsaved = true;
  saveNow();
}
for (const event of ['played', 'rewound']) on(event, fight => { if (fight.buster !== undefined && !fight.trial) keepNow(fight); });

// ---------- Gewinnchance: einfach ausprobieren ----------
// Eine Crew, die dem Ausguck folgt und nur einen Zug gegen den eisernen Rumpf aufhebt
function busterMove(fight, picks, hull) {
  const saved = hull && fight.buster < 2 ? picks.filter(id => id !== 'armament' && id !== 'archaeologist') : picks;
  return plainMove(fight, saved);
}
function tryBuster(call, picks) {
  const hull = hullIsWhole(call), observation = fighters().some(m => m.haki?.includes('observation'));
  let carry = freshCarry();
  for (let phase = 0; phase < BUSTER_PHASES.length; phase++) {
    const place = busterPlace({ ...call, carry, now: null }, phase);
    const fight = newFight({ ...tuned('fight', { ours: crewAtk(), theirs: call.atk, love: null, charger: null, quirk: {}, observation, specials: picks.length, threat: place.threat }, place, picks), trial: true });
    while (fight.us && fight.foe) playRound(fight, busterMove(fight, picks, hull));
    if (fight.foe) return phase;
    carry = carryOn(fight);
    if (carry.us < 70) carry.us = Math.min(100, carry.us + BUSTER_PATCH); else carry.spirit = Math.min(SPIRIT_MAX, carry.spirit + BUSTER_RALLY);
  }
  return BUSTER_PHASES.length;
}
// Anteil gewonnener Versuche, und wie viele es durch jede Phase schaffen
function busterOdds(fort, plan, trials = BUSTER_TRIALS) {
  const call = { fort, plan, atk: fortAtk(fort), carry: freshCarry(), now: null }, picks = suggestPicks(busterThreat(hullIsWhole(call)), ownSpecials()), through = BUSTER_PHASES.map(() => 0);
  pemaDish = null;
  for (let n = 0; n < trials; n++) { const reached = tryBuster(call, picks); for (let p = 0; p < reached; p++) through[p]++; }
  return through.map(n => n / trials);
}

// ---------- Bilder ----------
const fortFlagSpot = [47, 2];
// Festung im Meer: Felsen, zwei Mauerringe, Türme mit Kanonen. won: aufgebrochen, mit Trümmern im Wasser
const fortArts = [false, true].map(won => sprite(p => {
  const stone = won ? ['#8d8f98', '#6d707c', '#4f525f'] : ['#c9d3de', '#9fadbd', '#74839a'], roof = won ? '#4a4d5c' : '#2f5fd0';
  const block = (x, y, w, h, tone = 0) => { p(OUTLINE, x - 1, y - 1, w + 2, h + 2); p(stone[tone], x, y, w, h); p(stone[2], x + w - 3, y, 3, h); p(stone[Math.min(2, tone + 1)], x, y + h - 2, w - 3, 2); for (let r = 3; r < h - 2; r += 4) for (let c = r % 8 ? 2 : 5; c < w - 5; c += 7) p(stone[Math.min(2, tone + 1)], x + c, y + r, 3); };
  const teeth = (x, y, w) => { for (let c = 0; c < w; c += 5) { p(OUTLINE, x + c - 1, y - 4, 5, 4); p(stone[0], x + c, y - 3, 3, 4); } };
  for (let r = 0; r < 24; r++) { const wide = Math.round(47 * Math.sqrt(1 - ((r - 11) / 14) ** 2)); p(OUTLINE, 48 - wide - 1, 58 + r, wide * 2 + 2); p(r > 15 ? '#4a4238' : r % 5 ? '#6f6454' : '#85796a', 48 - wide, 58 + r, wide * 2); }
  block(12, 42, 72, 24, 1); teeth(12, 42, 72);
  for (const x of [22, 34, 57, 69]) { p(OUTLINE, x, 52, 6, 6); p(won ? '#2a2228' : '#ffd766', x + 1, 53, 4, 4); if (!won) { p('#1a1c26', x + 1, 54, 4, 3); } }
  p(OUTLINE, 43, 51, 11, 15); p(won ? '#17131a' : '#6a4424', 44, 52, 9, 14); if (!won) p('#d8a93a', 47, 58, 3, 2);
  for (const x of [6, 76]) { block(x, 34, 14, 32); teeth(x, 34, 14); p(OUTLINE, x + 4, 43, 5, 6); p(won ? '#17131a' : '#ffe08a', x + 5, 44, 3, 4); }
  block(36, 22, 24, 22); teeth(36, 22, 24); p(roof, 36, 27, 21, 3);
  for (const x of [40, 50]) { p(OUTLINE, x, 33, 5, 6); p(won ? '#17131a' : '#ffe08a', x + 1, 34, 3, 4); }
  if (!won) return;
  for (const [x, y] of [[16, 42], [20, 46], [24, 44], [28, 49], [70, 44], [66, 48]]) { p('#2a2228', x, y, 6, 5); p(stone[2], x + 1, y + 3, 4, 2); }
  for (const [x, y, lean] of [[2, 70, 3], [84, 72, -3], [26, 78, 2]]) { for (let n = 0; n < 12; n++) p(n % 4 ? '#6a3f1e' : '#8f592d', x + 3 + Math.round(n * lean / 6), y - n, 2); p('#bfe0f8', x + 2, y - 8, 6, 4); p('#e9f6ff', x, y, 9, 1); }
}, 96, 84));
function drawFort(g, n, x, y, now) {
  const won = fortWon(n), flag = (won ? FLAGS.own : FLAGS.marines)[Math.floor(now / 160) % 4];
  g.drawImage(fortArts[+won], x, y - 20);
  g.drawImage(flag, x + fortFlagSpot[0], y - 20 - 28 + 22);
  if (!won) { g.fillStyle = 'rgba(255, 216, 120, .22)'; for (const lamp of [6, 76]) g.fillRect(x + lamp + 1, y + 21, 12, 10); }
}
on('drawWater', (g, camX, camY, now) => {
  for (const [n, f] of game.buster.forts.entries()) {
    const x = f.x * TILE - camX, y = f.y * TILE - camY;
    if (x < -130 || y < -80 || x > canvas.width + 20 || y > canvas.height + 60) continue;
    g.fillStyle = 'rgba(190, 226, 246, .28)';
    g.beginPath(); g.ellipse(x + 48, y + 50, 62 + Math.sin(now / 700) * 2, 24, 0, 0, Math.PI * 2); g.fill();
    drawFort(g, n, x, y, now);
    g.fillStyle = 'rgba(255, 255, 255, .8)';
    for (let k = 0; k < 17; k++) if ((k * 5 + Math.floor(now / 220)) % 4) { const u = k / 8 - 1; g.fillRect(Math.round(x + 46 + u * 50), Math.round(y + 48 + Math.sqrt(Math.max(0, 1 - u * u)) * 14 + Math.sin(now / 300 + k)), 5, 2); }
    if (fortWon(n)) for (let k = 0; k < 3; k++) { const u = (now / 2600 + k / 3) % 1; g.globalAlpha = (1 - u) * .4; g.fillStyle = '#3a3640'; g.fillRect(Math.round(x + 20 + u * 10), Math.round(y + 18 - u * 26), 5 + Math.round(u * 5), 5 + Math.round(u * 4)); g.globalAlpha = 1; }
  }
});
on('drawMini', (g, now) => {
  if (busterIsKnown()) for (const f of game.buster.forts) { g.fillStyle = '#000'; g.fillRect(f.x - 2, f.y - 2, 8, 7); g.fillStyle = f.won ? '#35ff6b' : now % 1200 < 800 ? '#ffffff' : '#5ff5ff'; g.fillRect(f.x - 1, f.y, 6, 4); g.fillRect(f.x - 1, f.y - 1, 1, 1); g.fillRect(f.x + 1, f.y - 1, 2, 1); g.fillRect(f.x + 4, f.y - 1, 1, 1); }
});
// Kriegsschiffe, klein am Horizont. big: das Flaggschiff. ours: ein Schiff einer Division
const farShipArt = ({ big = false, ours = false }) => sprite(p => {
  const [sail, shade, trim] = ours ? ['#fffaf0', '#d3c19b', '#d8322a'] : ['#e9f6ff', '#9fc4e4', '#2f5fd0'], w = big ? 44 : 28, h = big ? 34 : 24, keel = h - 8;
  for (let r = 0; r < 7; r++) { p(OUTLINE, r + 1, keel + r, w - 2 - r * 2); p(r === 1 ? (big ? GOLD : trim) : ours ? '#7a4a26' : r < 4 ? '#5a6a86' : '#3a465e', r + 2, keel + r, w - 4 - r * 2); }
  for (const [x, wide, top] of big ? [[7, 10, 8], [18, 14, 2], [33, 8, 9]] : [[5, 8, 6], [15, 8, 3]]) {
    p('#4a2f1a', x + (wide >> 1), top - 2, 1, keel - top + 2);
    p(OUTLINE, x - 1, top, wide + 2, keel - top - 2); p(sail, x, top + 1, wide, keel - top - 4); p(shade, x + wide - 3, top + 1, 3, keel - top - 4); p(trim, x + 1, top + 4, wide - 3, 2);
  }
  for (let x = 6; x < w - 7; x += 5) p('#11131c', x, keel + 3, 2, 2);
}, big ? 44 : 28, big ? 34 : 24);
const farShips = { ship: farShipArt({}), big: farShipArt({ big: true }), ours: farShipArt({ ours: true }) };
// x, y: Mitte an der Wasserlinie. sunk 0 bis 1
function drawFarShip(g, art, x, y, { scale = 1, sunk = 0, flip = false }) {
  if (sunk >= 1) return;
  const w = Math.round(art.width * scale), h = Math.round(art.height * scale);
  g.save();
  g.beginPath(); g.rect(x - w, y - h * 2, w * 2, h * 2); g.clip();
  g.translate(Math.round(x), Math.round(y - h / 2 + sunk * h));
  if (flip) g.scale(-1, 1);
  g.rotate(sunk * .5);
  g.drawImage(art, -Math.floor(w / 2), -Math.floor(h / 2) + 1, w, h);
  g.restore();
  g.fillStyle = 'rgba(255, 255, 255, .7)';
  g.fillRect(Math.round(x - w * .45), Math.round(y), Math.round(w * .9), 1);
}
const smokeAt = (g, x, y, time) => { for (let k = 0; k < 4; k++) { const u = (time / 1800 + k / 4) % 1; g.globalAlpha = (1 - u) * .6; g.fillStyle = k % 2 ? '#2a2430' : '#4a4452'; g.fillRect(Math.round(x + u * 8 - 2), Math.round(y - u * 20), 4 + Math.round(u * 3), 4 + Math.round(u * 3)); } g.globalAlpha = 1; };
// Schiffe je Phase von hinten nach vorn. Was schon gesunken ist, raucht noch.
const SHIP_ROWS = [[.36, .5, .64, .78], [.3, .43, .57, .71, .86], [.62]];
function drawFleet(g, w, line, time, { there = BUSTER_SHIPS, beaten = 0, helpers = [], depth = 6, scale = 1 }) {
  let n = 0;
  SHIP_ROWS.forEach((row, phase) => row.forEach(at => {
    const mine = n++, big = phase === 2, art = big ? farShips.big : farShips.ship, order = big ? 0 : phase === 1 ? 1 : 2, x = at * w + Math.sin(mine * 7) * 4, y = line + order * depth, come = Math.max(0, Math.min(1, there - mine)), still = calmMotion.matches;
    if (!come) return;
    if (mine < beaten - 1 || mine < beaten && beaten % 1 === 0) return smokeAt(g, x, y, time + mine * 500);
    g.globalAlpha = come;
    drawFarShip(g, art, x + (1 - come) * 26, y + (still ? 0 : Math.round(Math.sin(time / 600 + mine) * .8)), { scale: scale * (big ? 1 : .72 + order * .1), sunk: mine < beaten ? beaten - mine : 0, flip: true });
    g.globalAlpha = 1;
    const shot = (time / 260 + mine * 13) % 47;
    if (come === 1 && !still && shot < 1 && there >= BUSTER_SHIPS) { g.fillStyle = '#ffe9a0'; g.fillRect(Math.round(x - 14), Math.round(y - 5), 6, 3); }
  }));
  // Schiffe der Divisions liegen links davon und schießen mit
  helpers.forEach((_, k) => {
    const x = w * (.2 + k * .07), y = line + depth * (1 + k % 2);
    drawFarShip(g, farShips.ours, x, y + Math.round(Math.sin(time / 640 + k * 2) * .8), { scale });
    if (!calmMotion.matches && (time / 240 + k * 7) % 19 < 1) { g.fillStyle = '#fff6c8'; g.fillRect(Math.round(x + 12), Math.round(y - 5), 6, 3); }
  });
}
const shipsBefore = phase => BUSTER_PHASES.slice(0, phase).reduce((sum, p) => sum + p.ships, 0);
// Hinter dem Kampf am Horizont: was von den zehn noch schwimmt. Eins davon liegt gerade vor dem Bug.
on('battleBack', (g, place, t) => {
  if (place.buster === undefined) return;
  const { buster: phase, help } = place, hurt = 1 - (game.buster.call?.now?.foe ?? place.health) / place.health;
  drawFleet(g, SCENE_W, 68, t * BATTLE_MS, { beaten: shipsBefore(phase) + (phase === 2 ? 1 : Math.floor(BUSTER_PHASES[phase].ships * hurt)), helpers: help.busy ? [1] : [], depth: 4, scale: .8 });
});
// Weites Bild für Plan, Alarm, Pause und Ende. state(time): was gerade zu sehen ist, siehe drawFleet
const VIEW_W = 560, VIEW_H = 168, VIEW_LINE = 92;
function busterPicture(fort, state) {
  const c = makeCanvas(VIEW_W, VIEW_H), g = c.getContext('2d'), started = performance.now();
  c.className = 'busterPicture';
  c.setAttribute('aria-hidden', 'true');
  g.imageSmoothingEnabled = false;
  const back = scenery('dread', 'newWorld', VIEW_W, VIEW_H, VIEW_LINE - 8);
  (function frame() {
    const now = performance.now() - started, still = calmMotion.matches, view = state(now), won = fortWon(fort);
    if (!c.isConnected && now > 500) return;
    drawScenery(g, back, still ? 0 : now, 30);
    drawFleet(g, VIEW_W * .8, VIEW_LINE + 2, now, view);
    g.drawImage(fortArts[+won], VIEW_W - 122, VIEW_LINE - 54);
    g.drawImage((won ? FLAGS.own : FLAGS.marines)[still ? 0 : Math.floor(now / 160) % 4], VIEW_W - 122 + fortFlagSpot[0], VIEW_LINE - 80 + 20);
    g.fillStyle = 'rgba(255, 255, 255, .55)';
    for (let n = 0; n < 12; n++) if ((n + Math.floor(now / 260)) % 3) g.fillRect(VIEW_W - 116 + n * 7, VIEW_LINE + 26 + n % 2, 5, 1);
    if (view.ring) for (let n = 0; n < 3; n++) {      // die Schnecke ruft: Ringe über der Festung
      const age = (now / 900 + n / 3) % 1;
      g.strokeStyle = `rgba(255, 216, 90, ${(1 - age) * .9})`; g.lineWidth = 2;
      g.beginPath(); g.arc(VIEW_W - 74, VIEW_LINE - 40, 8 + age * 54, 0, Math.PI * 2); g.stroke();
    }
    const ship = shipArts.player[game.shipLevel].side, bob = still ? 0 : Math.round(Math.sin(now / 520) * 1.5);
    g.drawImage(ship, 18, VIEW_H - ship.height - 2 + bob);
    g.fillStyle = 'rgba(255, 255, 255, .8)';
    for (let n = 0; n < ship.width / 5 - 2; n++) if ((n * 3 + Math.floor(now / 140)) % 4) g.fillRect(24 + n * 5, VIEW_H - 5 + (n + Math.floor(now / 230)) % 2, 4, 1);
    requestAnimationFrame(frame);
  })();
  return c;
}
Object.assign(SOUNDS, {
  // Die goldene Schnecke: zwei kurze, wacklige Rufe, dazu fern eine Trommel
  busterRing(t) {
    for (const at of [0, .16, .32, .9, 1.06, 1.22]) bellTone(t + at, at % .32 < .1 ? 81 : 76, .22, .022);
    [0, .9, 1.8, 2.3].forEach((at, n) => thump(t + at, .06 + n * .012));
    brass(t + 1.8, [45, 52], 1.3, .016);
  },
  busterPhase(t) {
    [0, .22, .33, .66].forEach((at, n) => thump(t + at, .07 + n * .01));
    brass(t + .66, [45, 52, 57], .9, .018);
  },
});

// ---------- Plan: welche Division hilft in welcher Phase ----------
let busterPlan = [null, null, null], chosenFort = 0;
const oddsKnown = new Map();         // gleiche Frage, gleiche Antwort: sonst springt die Zahl bei jedem Klick
function planOdds(fort, plan) {
  const id = JSON.stringify([fort, plan, crewAtk(), fortAtk(fort), ownSpecials(), game.rooms, fighters().map(m => [m.legend, m.haki]), LORD_IDS.map(l => game.lords[l].stars), plan.map(d => d === null ? 0 : [divisionAtk(game.divisions[d]), callingsIn(game.divisions[d])])]);
  if (!oddsKnown.has(id)) { if (oddsKnown.size > 60) oddsKnown.clear(); oddsKnown.set(id, busterOdds(fort, plan)); }
  return oddsKnown.get(id);
}
const oddsText = share => share < .01 ? 'under 1%' : share > .99 ? 'over 99%' : `${Math.round(share * 100)}%`;
const onlyShare = share => Math.round(berryLost(share * 100));
const planOpen = n => atFort() === n;
function helpLines(division, phase, atk) {
  const { ships, danger, text, free } = BUSTER_PHASES[phase], help = busterHelp(division, phase, atk);
  if (!help.busy) return [element('p', 'warning', `${danger}: ${text}`), ...(division ? [element('p', 'label', `Too weak to help: one warship has ${shipOfFleet(atk).toLocaleString('en-US')} ATK, they have ${help.atk.toLocaleString('en-US')}.`)] : [])];
  const held = phase === 2 ? `They weaken the flagship: it starts with ${phaseHealth(phase, help.busy)} instead of ${BUSTER_PHASES[phase].health} health.` : `They keep ${help.busy} of ${ships} warships busy.`;
  return [element('p', 'win', free), element('p', 'label', held), ...help.roles.filter(role => role !== 'fighter' || help.busy < BUSTER_PHASES[phase].most || divisionAtk(division) / shipOfFleet(atk) < help.busy).map(role => element('p', 'label', `${CALLINGS[role].name}: ${BUSTER_CALLINGS[role].text}.`))];
}
const whyBusy = division => division.repair ? 'needs repairs' : 'is away';
function openFort(n, focus) {
  chosenFort = n;
  const { name, chief, share, least, fame, prize } = BUSTER_FORTS[n], f = game.buster.forts[n], here = planOpen(n), about = share => share < .01 || share > .99 ? '' : 'about ';
  releaseKeys();
  if (f.won) return ask({ title: name, text: `You took this fortress from ${chief}, against ten warships. ${prize}`, content: busterPicture(n, () => ({ there: 0 })), buttons: [{ label: 'Continue' }] });
  busterPlan = busterPlan.map(d => (canFightCall(game.divisions[d]) ? d : null));
  const atk = fortAtk(n), odds = planOdds(n, busterPlan), view = element('div', 'busterView'), cards = element('div', 'busterPhases');
  cards.append(...BUSTER_PHASES.map(({ name: title, ships }, phase) => {
    const card = element('div', 'busterPhase'), crews = element('div', 'busterCrews');
    const choose = d => {
      busterPlan = busterPlan.map((other, p) => p === phase ? d : other === d ? null : other);
      playSound('pick');
      openFort(n, `${phase}-${d}`);
    };
    crews.append(...[null, ...game.divisions.keys()].map(d => {
      const division = game.divisions[d], able = d === null || canFightCall(division), b = button(d === null ? 'Alone' : game.divisions.length > 1 ? DIVISION_NAMES[d].split(' ')[0] : DIVISION_NAMES[d], able, () => choose(d));
      b.className = busterPlan[phase] === d ? 'picked' : '';
      b.setAttribute('aria-pressed', busterPlan[phase] === d);
      b.dataset.crew = `${phase}-${d}`;
      if (d !== null) b.setAttribute('aria-label', `With your ${DIVISION_NAMES[d]}`);
      if (d !== null) b.title = able ? `${divisionAtk(division).toLocaleString('en-US')} ATK, led by ${division.members[0].name}` : `${DIVISION_NAMES[d]} ${whyBusy(division)}.`;
      return b;
    }));
    card.append(element('div', 'label', `Phase ${phase + 1}`), element('b', '', title), element('div', 'label', `${ships} ${ships === 1 ? 'warship' : 'warships'}`), ...(game.divisions.length ? [crews] : []), ...helpLines(game.divisions[busterPlan[phase]], phase, atk));
    return card;
  }));
  const chance = element('p', 'busterOdds'), sent = busterPlan.some(d => d !== null);
  chance.append(`Your chance to beat all three phases is ${about(odds[2])}`, element('b', odds[2] >= .5 ? 'win' : 'loss', oddsText(odds[2])), `, if you follow your lookout. Phase 1: ${oddsText(odds[0])}, phase 2: ${oddsText(odds[1])}.`);
  view.append(busterPicture(n, () => ({ helpers: busterPlan.filter(d => d !== null) })), chance,
    ...(game.divisions.length ? [element('p', 'label', 'Choose for each phase: fight it alone, or let a Division help.')] : []), cards,
    element('p', 'label', 'Your health, spirit and used special moves carry over from phase to phase. All marines carry Seastone: Devil Fruit moves cost 1 spirit more.'),
    element('p', 'label', `${game.divisions.length ? `A Division that fights needs repairs afterwards${sent ? '' : ', but nobody dies'}. Until then, it does not guard your islands.` : 'You have no Divisions yet. Found one in the crew window, and it can take care of a phase for you.'}`),
    element('p', '', `Win: up to ${plainNumber(roundFame(fame))} bounty${f.held ? `, your ${formatBerry(f.held)} back` : ''}, and for good: ${prize}`),
    element('p', '', `Lose: they lock up ${onlyShare(BUSTER_TOLL)}% of your Berry here until you take the fortress. Everybody lives. It is never game over.`));
  reopenFight = () => openFort(n);
  ask({
    title: `${name}, a marine fortress`,
    text: `Attack it, and ${chief} answers with a Buster Call: ten warships at once. Together they have ${atk.toLocaleString('en-US')} ATK (${atk > least ? `${share}% of yours` : 'the least they send'}), your crew has ${crewAtk().toLocaleString('en-US')}.${here ? '' : ' Sail there to attack.'}`,
    content: view, buttons: here ? [{ label: 'Attack the fortress', action: () => prepareCall(n) }, { label: 'Leave' }] : [{ label: 'Close' }],
  });
  if (focus) view.querySelector(`[data-crew="${focus}"]`)?.focus({ preventScroll: true });
}
function prepareCall(fort) {
  const draft = { fort, atk: fortAtk(fort), plan: [...busterPlan], picks: [], dish: null, phase: 0, step: 'intro', carry: freshCarry(), now: null }, place = busterPlace(draft);
  if (hullIsWhole(draft)) place.threat = busterThreat(true);
  chooseMoves(place, picks => tuned('fightStart', () => startCall({ ...draft, picks: [...picks], dish: pemaDish }), place)());
}
function keepCall() { unsaved = true; saveNow(); }
function startCall(call) {
  game.buster.call = call;
  game.buster.forts[call.fort].tries++;
  keepCall();
  showAlarm();
}

// ---------- Ablauf: Alarm, Kampf, Atempause, nächste Phase ----------
function showAlarm() {
  const { fort, plan } = game.buster.call, { name, chief } = BUSTER_FORTS[fort], view = element('div', 'battle busterView'), line = element('p', 'busterShout', 'Brrring! Brrring!'), still = calmMotion.matches;
  view.append(busterPicture(fort, now => ({ ring: now < 5200, there: still ? BUSTER_SHIPS : Math.max(0, (now - 900) / 340), helpers: plan.filter(d => d !== null) })), line);
  playSound('busterRing');
  ask({ title: 'Buster Call!', text: `${chief} picks up the golden snail of ${name}. Sails rise on the horizon, one after another.`, content: view, buttons: [{ label: 'Hold your course', action: () => {
    game.buster.call.step = 'fight';
    keepCall();
    fightPhase();
  } }], mustChoose: true });
  setTimeout(() => { if (line.isConnected) { line.textContent = 'Ten warships!'; playSound('busterPhase'); } }, still ? 0 : 4300);
}
function fightPhase() {
  const { call } = game.buster;
  pemaDish = call.dish;
  if (call.now && (!call.now.us || !call.now.foe)) return endPhase(!call.now.foe);      // neu geladen, nachdem die letzte Runde schon entschieden war
  playSound('busterPhase');
  commandBattle(busterPlace(call), call.picks);
}
// view fehlt, wenn die Seite dazwischen neu geladen wurde
function endPhase(won, view) {
  const { call } = game.buster, { now } = call;
  view?.querySelector('.masterful')?.remove();      // hier lernt niemand schneller
  call.carry = { us: now.us, spirit: now.spirit, used: now.used, saved: now.saved, fed: now.fed, plates: now.plates, rewound: now.rewound };
  if (!won) return loseCall(BUSTER_TOLL, false);
  if (call.phase === BUSTER_PHASES.length - 1) return winCall(view);
  call.step = 'between';
  call.now = null;
  keepCall();
  playSound('win');
  showPause();
}
function showPause() {
  const { call } = game.buster, { phase, plan, fort, carry } = call, next = phase + 1, { name, ships } = BUSTER_PHASES[next], view = element('div', 'battle busterView'), box = element('div', 'busterPhase'), state = element('p', 'busterState');
  const go = change => () => {
    change(call.carry);
    Object.assign(call, { phase: next, step: 'fight', now: null });
    keepCall();
    fightPhase();
  };
  state.append(element('b', '', `Health ${carry.us} / 100`), element('b', '', `Spirit ${'●'.repeat(carry.spirit)}${'○'.repeat(SPIRIT_MAX - carry.spirit)}`));
  box.append(element('div', 'label', `Next: phase ${next + 1} of 3`), element('b', '', name), element('div', 'label', `${ships} ${ships === 1 ? 'warship' : 'warships'}`), ...helpLines(game.divisions[plan[next]], next, call.atk));
  view.append(busterPicture(fort, () => ({ beaten: shipsBefore(next), helpers: plan.slice(next).filter(d => d !== null) })), state, box, element('p', 'busterOdds', 'The smoke gives you a moment. What do you do with it?'));
  ask({ title: `${['Four', 'Nine'][phase]} warships down!`, content: view, mustChoose: true, buttons: [
    { label: `Patch up: +${BUSTER_PATCH} health`, action: go(c => { c.us = Math.min(100, c.us + BUSTER_PATCH); }) },
    { label: `Rally: +${BUSTER_RALLY} spirit`, action: go(c => { c.spirit = Math.min(SPIRIT_MAX, c.spirit + BUSTER_RALLY); }) },
  ] });
}
// Wer mitgefahren ist, muss in die Werft. Divisions für Phasen, zu denen es nicht kam, wurden nicht gebraucht.
function repairHelpers({ plan, phase, fort }, won) {
  const helped = plan.slice(0, phase + 1).filter(d => d !== null && game.divisions[d]).map(d => game.divisions[d]);
  for (const division of helped) {
    division.repair = repairTime(division);
    if (won) division.members[0].medals = (division.members[0].medals || 0) + 1;
    report(division, won ? `Fought in the Buster Call at ${BUSTER_FORTS[fort].name} and won.` : `Fought in the Buster Call at ${BUSTER_FORTS[fort].name}. Everybody lives.`, won);
  }
  return helped;
}
const repairText = helped => helped.length ? ` ${helped.length > 1 ? 'Your Divisions need' : `Your ${divisionName(helped[0])} needs`} repairs now.` : '';
function loseCall(share, left) {
  const { call } = game.buster, { fort, phase } = call, f = game.buster.forts[fort], { name } = BUSTER_FORTS[fort], lost = roundBerry(berryLost(game.berry * share)), sunk = shipsBefore(phase), helped = repairHelpers(call, false), view = element('div', 'busterView');
  game.berry -= lost;
  f.held += lost;
  game.buster.call = null;
  keepCall();
  playSound(left ? 'cannons' : 'lose');
  afterDeal();
  view.append(element('div', 'battleResult loss', left ? 'You got away' : 'Loss'), busterPicture(fort, () => ({ beaten: sunk })));
  ask({ title: left ? 'You break through and escape' : 'The Buster Call was too much', text: `${lost ? `The marines lock up ${formatBerry(lost)} in ${name}. ` : ''}Everybody is alive, and your ship still floats.${repairText(helped)} ${f.held ? `Take the fortress, and you get ${lost < f.held ? `all ${formatBerry(f.held)}` : 'it'} back. ` : ''}You can try again whenever you like.`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
}
function winCall(fightView) {
  const { call } = game.buster, { fort } = call, f = game.buster.forts[fort], { name, chief, prize, fame } = BUSTER_FORTS[fort], back = f.held, helped = repairHelpers(call, true), view = element('div', 'busterView');
  f.won = true;
  f.held = 0;
  game.berry += back;
  game.buster.call = null;
  const amount = addDeed('base', `beating the Buster Call at ${name}`, fame);
  keepCall();
  applyFlag(game.flag);
  const card = element('div', 'trophyCard'), box = element('div'), all = fortsWon() === BUSTER_FORTS.length;
  box.append(element('div', 'label', 'New pennant on your mast'), element('b', '', `Pennant of ${name}`), element('p', '', prize));
  card.append(trophyShipPicture(), box);
  view.append(element('div', 'battleResult win', 'Ten warships down!'), busterPicture(fort, () => ({ beaten: BUSTER_SHIPS })), ...(amount ? [element('p', 'deed', `Your bounty: +${plainNumber(amount)} for beating the Buster Call at ${name}`)] : []), card,
    ...(all ? [element('p', 'win masterful', 'All three fortresses are yours. The golden snail is a sign for your flag now: choose it in the crew window.')] : []));
  fightView?.remove();
  playSound('win');
  playSound('magic', .6);
  afterDeal();
  ask({ title: `${name} is yours!`, text: `${chief} lowers the flag. Yours flies over the fortress now.${back ? ` In its vault, you find your ${formatBerry(back)}.` : ''}${repairText(helped)}${helped.length ? ` ${helped.map(d => d.members[0].name).join(' and ')} wear${helped.length > 1 ? '' : 's'} a medal for it.` : ''}`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
}
tune('fightFoot', (parts, fight, playing) => {
  if (fight.buster === undefined) return parts;
  const { phase, plan, atk } = game.buster.call, { danger, text } = BUSTER_PHASES[phase], share = onlyShare(BUSTER_LEAVE_TOLL), free = busterHelp(game.divisions[plan[phase]], phase, atk).busy, away = button('Break off', playing && fight.round > 1, () => ask({ title: 'Break off the attack?', text: `Everybody lives, but the marines lock up ${share}% of your Berry in the fortress. The next try starts at phase 1 again.`, mustChoose: true, buttons: [
    { label: 'Keep fighting', action: fightPhase }, { label: 'Break off', action: () => loseCall(BUSTER_LEAVE_TOLL, true) }] }));
  away.title = 'Everybody survives.';
  return [element('span', `lordTarget ${free ? 'win' : ''}`, free ? `${DIVISION_NAMES[plan[phase]]}: ${BUSTER_PHASES[phase].free}` : `${danger}: ${text}`), ...parts, away, element('span', 'label', `${fight.round > 1 ? '' : 'From round 2 on. '}Everybody lives, but it costs ${share}% of your Berry.`)];
});
// Nach dem Laden geht ein angefangener Buster Call sofort weiter, genau dort, wo er war
on('idle', () => {
  const { call } = game.buster;
  if (!call || $('dialog').open) return;
  releaseKeys();
  if (call.step === 'intro') showAlarm(); else if (call.step === 'between') showPause(); else fightPhase();
});

// ---------- Auf der Karte ----------
const atFort = () => game.buster.forts.findIndex(f => { const { w, h } = SHIPS[game.shipLevel], { x, y } = game.ship; return x < f.x + FORT_W && x + w > f.x && y < f.y + FORT_H && y + h > f.y; });
let fortLeft = -1;                   // hier ist das Fenster schon aufgegangen, es kommt erst nach dem Wegfahren wieder
on('start', () => { fortLeft = atFort(); busterPlan = [null, null, null]; });
on('step', () => {
  const n = atFort();
  if (n === fortLeft) return;
  fortLeft = n;
  if (n >= 0 && !fortWon(n)) { playSound('encounter'); openFort(n); }
});
const fortAt = ({ x, y }) => game.buster.forts.findIndex(f => x >= f.x && x < f.x + FORT_W && y >= f.y - 1 && y < f.y + FORT_H);
on('clickSea', hit => {
  const n = hit.ship ? -1 : fortAt(hit);
  if (n < 0 || $('dialog').open) return;
  playSound('click');
  if (inMySea(game.buster.forts[n])) openFort(n); else showMessage('Too far away. You can only look at places in the sea you are in.');
});
tune('clickable', (is, hit) => is || fortAt(hit) >= 0);

// ---------- Was die Festungen bewirken und was davon zu sehen ist ----------
tune('huntPause', ms => fortWon(0) ? Math.round(ms * FORT_HUNT_PAUSE) : ms);
tune('divisionRepair', ms => fortWon(1) ? Math.round(ms * FORT_REPAIR) : ms);
tune('safeAtk', atk => fortWon(2) ? Math.round(atk * FORT_GUARD / 10) * 10 : atk);
// Goldene Wimpel am Hauptmast, einer je Festung
function goldPennants(p, x, y, step) {
  for (let n = 0; n < fortsWon(); n++) for (let c = 0; c < 8; c++) { const h = 4 - (c >> 1), top = y + n * step + (c >> 1); p(OUTLINE, x - 1 - c, top - 1, 1, h + 2); p(c % 3 ? '#ffd13c' : '#fff0a0', x - 1 - c, top, 1, h); if (h > 2) p('#b8801c', x - 1 - c, top + h - 1); }
}
tune('shipLook', look => game && fortsWon() ? { ...look,
  extra: (p, o, t, level) => { look.extra?.(p, o, t, level); const [x, y] = TROPHY_SPOTS[level].mast; goldPennants(p, o + x, t + y + 2, level ? 6 : 5); },
  extraFront: (p, spot, fromBehind) => { look.extraFront?.(p, spot, fromBehind); goldPennants(p, spot.x, Math.max(2, spot.mast + 2), 6); },
} : look);
tune('personName', (cell, { medals }) => {
  if (medals) cell.append(element('div', 'fame', `★ ${plural(medals, 'medal')} from a Buster Call`));
  return cell;
});
SYMBOLS.snail = { name: 'Golden Snail', rows: ['#.#....', '#.#.##.', '###...#', '.##.#.#', '.##..#.', '.######', '#######'] };
tune('lockedSymbols', locked => game?.buster && fortsWon() === BUSTER_FORTS.length ? locked : { ...locked, snail: 'Take all three marine fortresses' });

const busterTitle = element('summary'), busterBook = element('div');
busterTitle.id = 'busterTitle';
{
  const part = element('details');
  part.append(busterTitle, busterBook);
  $('rooms').before(part);
}
on('crewWindow', () => {
  busterTitle.parentNode.hidden = !shows('buster');
  busterTitle.textContent = `Marine fortresses (${fortsWon()} of ${BUSTER_FORTS.length})`;
  const grid = element('div', 'albumGrid busterGrid');
  grid.append(...BUSTER_FORTS.map(({ name, prize }, n) => {
    const f = game.buster.forts[n], b = button('', true, () => openFort(n));
    b.className = `albumCard met ${f.won ? 'crew' : ''}`;
    b.append(copyCanvas(fortArts[+f.won], 'busterFort'), element('b', '', name), element('span', f.won ? 'win' : '', f.won ? 'Yours' : `${fortAtk(n).toLocaleString('en-US')} ATK${f.held ? `, holds ${formatBerry(f.held)}` : ''}`), element('span', 'label', prize));
    return b;
  }));
  busterBook.replaceChildren(element('p', 'label', 'Three fortresses in the New World. Attack one, and you face a Buster Call: ten warships in three phases. Click one to plan.'), grid);
});
