// ---------- Einzigartige Teufelsfrüchte: Tabelle und Regeln im Kampf ----------
// Jede gibt es nur einmal pro Welt. Wer eine trägt, behält person.fruit = Art (ATK, Konter und Bedrohungen wie bisher) und hat dazu person.power = Schlüssel
// aus POWERS. person.awake: erwacht, dann gilt der stärkere Zug. Wie die Früchte in der Welt verteilt sind, steht in js/powerlife.js.
// Eine neue Frucht braucht nur einen Eintrag hier: rarity 1 selten bis 3 häufig, color und sign für das Symbol, omen aus OMENS für gegnerische Captains,
// world = [Text, Text erwacht] für die Wirkung außerhalb des Kampfs, dazu move und awake (nur was sich ändert).
// Ein Zug kennt deal, take, next, heal und cost wie in SPECIALS (js/tactics.js), cost ist ohne Angabe 1. Dazu die Bausteine:
//   vs: { zug: [deal, take] } andere Werte, je nachdem, was der Gegner gerade macht · wild: [von, bis] deal wird ausgewürfelt, twice nimmt den besseren von zwei Würfen
//   spirit: bekommt man dazu, bei vs nur gegen den Zug spiritVs · pay: kostet Health, unter payStops Health heilt es stattdessen
//   force: Züge, zu denen der Gegner danach gezwungen ist ('love' = Lieblingszug) · lull: verschläft dabei auch den großen Schlag · steal: der nächste große Schlag fällt aus
//   sure: so viele Meldungen des Ausgucks stimmen danach sicher · refresh: der letzte andere besondere Zug lässt sich noch einmal nutzen
//   auto: löst von selbst aus (AUTOS), kostet nichts · adds: Wirkungen für die nächsten Runden, siehe EFFECTS
const POWERS = {
  badger: { name: 'Badger', type: 'zoan', rarity: 3, omen: 'crush', color: '#5b6b4a', sign: ['#.....#', '##...##', '#.#.#.#', '##.#.##', '.##.##.', '..#.#..', '...#...'],
    move: { name: 'Stubborn Claws', deal: 1.3, take: .7, vs: { board: [2.2, .4] }, text: 'A solid hit. Against boarding, it hits much harder.' },
    awake: { adds: [{ guard: .5, left: 1 }], text: 'Hits much harder against boarding, and you take half damage next round.' } },
  hermit: { name: 'Hermit Crab', type: 'zoan', rarity: 3, omen: 'shell', color: '#c2683e', sign: ['..###..', '.#...#.', '#..#..#', '#.#.#.#', '#..##.#', '.#...##', '#.#.#.#'],
    move: { name: 'Shell Game', deal: .3, take: .1, next: 1.5, text: 'You hide in the shell, and your next attack is stronger.' },
    awake: { adds: [{ beats: { cover: ['board', 'cover'] }, left: 1 }], text: 'You hide, your next attack is stronger, and cover beats everything next round.' } },
  walrus: { name: 'Walrus', type: 'zoan', rarity: 3, omen: 'crush', color: '#6d5a78', sign: ['.#####.', '#.#.#.#', '#######', '##...##', '.#...#.', '.#...#.', '.#...#.'],
    move: { name: 'Tusk Slam', deal: 1.95, take: .8, pay: 8, text: 'Costs 8 of your own health, but hits very hard.' },
    awake: { deal: 2.4, take: .5, payStops: 50, text: 'Hits very hard for 8 health. Below 50 health, it heals you by 10 instead.' } },
  snail: { name: 'Snail', type: 'zoan', rarity: 3, omen: 'shell', color: '#9a8a3a', sign: ['#.#....', '#.#.##.', '.#.#..#', '.#.#.##', '.#.#..#', '.######', '#######'],
    move: { name: 'Slow Comfort', deal: .3, take: .25, heal: 18, text: 'Restores 18 health behind a thick shell.' },
    awake: { heal: 34, take: .1, text: 'Restores 34 health behind a very thick shell.' },
    world: ['On guard, their island needs 25% less ATK to be safe.', 'On guard, their island and the two nearest ones of yours need 25% less ATK to be safe.'] },
  porcupine: { name: 'Porcupine', type: 'zoan', rarity: 3, omen: 'poison', color: '#7a5a34', sign: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
    move: { name: 'Quill Coat', auto: 'quills', back: .6, text: 'The first clash you lose hurts them too: 60% of the damage.' },
    awake: { back: .7, charges: true, text: 'The first clash you lose or huge attack you suffer hurts them too: 70% of the damage.' } },
  albatross: { name: 'Albatross', type: 'zoan', rarity: 2, omen: 'blind', color: '#4f8fb8', sign: ['.......', '#.....#', '##...##', '.##.##.', '..###..', '...#...', '...#...'],
    move: { name: 'Wing Gust', deal: 1.1, take: .3, text: 'Strikes and pushes their shots aside.' },
    awake: { deal: 1.3, take: .2, text: 'A storm of feathers strikes, and hardly anything hits you.' },
    world: ['Your ship sails 20% faster.', 'Your ship sails 40% faster.'] },
  magpie: { name: 'Magpie', type: 'zoan', rarity: 2, omen: 'steal', color: '#4a5f86', sign: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
    move: { name: 'Shiny Theft', deal: 1, take: .7, vs: { cannons: [1.6, .2] }, spirit: 1, spiritVs: 'cannons', text: 'Better against cannons: it hits harder and gives you 1 spirit.' },
    awake: { deal: 1.2, take: .5, steal: true, text: 'Better against cannons, and steals their next huge attack.' },
    world: ['You find 20% more Berry on beaten ships.', 'You find 40% more Berry on beaten ships.'] },
  lamprey: { name: 'Lamprey', type: 'zoan', rarity: 2, omen: 'drain', color: '#7b2f4a', sign: ['.#####.', '#.#.#.#', '##...##', '#.....#', '##...##', '#.#.#.#', '.#####.'],
    move: { name: 'Latch On', deal: .8, take: .6, adds: [{ deal: .15, heal: 4, left: 3 }], text: 'For 3 rounds, you hit harder and restore 4 health.' },
    awake: { deal: 1, take: .5, adds: [{ deal: .2, heal: 6, left: Infinity, untilLoss: true }], text: 'You hit harder and restore 6 health every round until you lose a clash.' } },
  griffin: { name: 'Griffin', type: 'zoan', rarity: 1, omen: 'pierce', color: '#c99a1e', sign: ['##...##', '###.###', '.#####.', '..###..', '.#####.', '#..#..#', '...#...'],
    move: { name: 'Sky Dominion', cost: 2, deal: 1.5, take: .3, adds: [{ beats: { board: ['cannons'] }, left: 3 }], text: 'For 3 rounds, boarding also beats cannons.' },
    awake: { cost: 1, deal: 1, take: .4, adds: [{ master: true, left: 2 }], text: 'Costs less, and for 2 rounds, the first move you play next beats everything.' } },
  kraken: { name: 'Kraken', type: 'zoan', rarity: 1, omen: 'steal', color: '#23808c', sign: ['..###..', '.#####.', '.#.#.#.', '.#####.', '#.#.#.#', '#.#.#.#', '.#.#.#.'],
    move: { name: 'Grasping Arms', cost: 2, deal: 1.5, take: .3, force: ['board'], text: 'Drags them closer: next, they have to board you.' },
    awake: { cost: 1, deal: .5, take: .6, force: ['board', 'board'], text: 'Costs less, and they have to board you twice.' } },

  echo: { name: 'Echo', type: 'paramecia', rarity: 3, omen: 'pierce', color: '#8a4fc0', sign: ['#..#..#', '.#..#..', '..#..#.', '..#..#.', '..#..#.', '.#..#..', '#..#..#'],
    move: { name: 'Second Voice', deal: .8, take: .6, adds: [{ echo: .8, times: 1, left: Infinity }], text: 'Your next normal hit strikes again a round later, at 80%.' },
    awake: { deal: 1, adds: [{ echo: .8, times: 3, left: Infinity }], text: 'Your next three normal hits strike again a round later, at 80%.' } },
  applause: { name: 'Applause', type: 'paramecia', rarity: 3, omen: 'steal', color: '#d0588e', sign: ['..#.#..', '.#.#.#.', '.#.#.##', '.######', '.######', '..####.', '..###..'],
    move: { name: 'Standing Ovation', cost: 0, deal: .8, take: .5, spirit: 1, text: 'Costs nothing and gives you 1 spirit.' },
    awake: { deal: 1.2, take: .3, spirit: 2, text: 'Costs nothing and gives you 2 spirit.' },
    world: ['Beaten pirates join you 25% more often.', 'Beaten pirates join you 50% more often.'] },
  cork: { name: 'Cork', type: 'paramecia', rarity: 3, omen: 'crush', color: '#a9794a', sign: ['.#####.', '.#####.', '..###..', '..###..', '.#...#.', '#..#..#', '...#...'],
    move: { name: 'Bottled Up', deal: .5, take: .6, adds: [{ store: .35, held: 0, left: 2 }], text: 'After 2 rounds, 35% of the damage you took pops back at them.' },
    awake: { take: .4, adds: [{ store: .35, held: 0, left: 3 }], text: 'After 3 rounds, 35% of the damage you took pops back at them.' } },
  hiccup: { name: 'Hiccup', type: 'paramecia', rarity: 3, omen: 'blind', color: '#4aa58c', sign: ['.##.##.', '#..#..#', '...#...', '..#....', '..#....', '.......', '..#....'],
    move: { name: 'Hic!', deal: 1.3, take: .7, wild: [.4, 2.8], text: 'Anything from a tickle to a huge blow. Nobody knows.' },
    awake: { deal: 1.7, take: .5, twice: true, text: 'Anything from a tickle to a huge blow, and you get the better of two tries.' } },
  wishbone: { name: 'Wishbone', type: 'paramecia', rarity: 3, omen: 'drain', color: '#b0ab8c', sign: ['..##...', '..##...', '..#.#..', '.#..#..', '.#...#.', '#....#.', '#.....#'],
    move: { name: 'Lucky Break', auto: 'wish', wish: [45, 0], text: 'When you fall below 30 health, a coin flip restores 45 health or nothing.' },
    awake: { wish: [55, 25], text: 'When you fall below 30 health, a coin flip restores 55 or 25 health.' } },
  quilt: { name: 'Quilt', type: 'paramecia', rarity: 3, omen: 'shell', color: '#5f79c9', sign: ['###.###', '#.#.###', '###.###', '.......', '###.###', '###.#.#', '###.###'],
    move: { name: 'Patchwork', auto: 'patch', soften: .4, spread: .5, text: 'Softens the first hit over 25 and spreads the rest over 4 rounds.' },
    awake: { soften: .2, spread: .2, untilWin: true, text: 'Softens the first hit over 25. If you win a clash, the rest of it is gone.' } },
  ledger: { name: 'Ledger', type: 'paramecia', rarity: 2, omen: 'steal', color: '#3f7f5a', sign: ['#######', '#..#..#', '#######', '#..#..#', '#######', '#..#..#', '#######'],
    move: { name: 'Balanced Books', deal: .4, take: .4, heal: 26, text: 'Pays you back 26 health.' },
    awake: { deal: .6, heal: 40, take: .2, text: 'Pays you back 40 health.' },
    world: ['Hiring people costs 10% less.', 'Hiring people costs 20% less.'] },
  rumor: { name: 'Rumor', type: 'paramecia', rarity: 2, omen: 'blind', color: '#a04f5a', sign: ['.#####.', '#.....#', '#.#.#.#', '#.....#', '.#####.', '.##....', '.#.....'],
    move: { name: 'Loose Lips', deal: .4, take: .7, sure: 2, text: 'Your lookout is right for sure in the next 2 rounds.' },
    awake: { deal: .5, take: .7, sure: 3, text: 'Your lookout is right for sure in the next 3 rounds.' },
    world: ['The marines pay 50% more for people you hand over.', 'The marines pay 50% more for people you hand over, and hunt you half as often.'] },
  lullaby: { name: 'Lullaby', type: 'paramecia', rarity: 2, omen: 'blind', color: '#5a5fb0', sign: ['..#####', '..#...#', '..#...#', '..#...#', '.##..##', '###.###', '.#...#.'],
    move: { name: 'Drowsy Tune', deal: .6, take: .5, force: ['cover'], text: 'Makes them sleepy: next, they take cover.' },
    awake: { deal: 1, take: .4, lull: true, text: 'Next, they take cover, and even sleep through a huge attack.' } },
  pendulum: { name: 'Pendulum', type: 'paramecia', rarity: 2, omen: 'pierce', color: '#8d7a2c', sign: ['#######', '...#...', '...#...', '....#..', '....#..', '....##.', '....##.'],
    move: { name: 'Steady Swing', deal: .7, take: .6, adds: [{ swing: 0, more: 1.4, less: .6, left: 4 }], text: 'For 4 rounds, you hit 40% harder and take 40% less, in turns.' },
    awake: { deal: .9, adds: [{ swing: 0, more: 1.5, less: .5, left: Infinity }], text: 'For the whole fight, you hit 50% harder and take 50% less, in turns.' } },
  domino: { name: 'Domino', type: 'paramecia', rarity: 2, omen: 'crush', color: '#54708c', sign: ['#######', '#.....#', '#.#.#.#', '#######', '#...#.#', '#.#...#', '#######'],
    move: { name: 'Chain Reaction', deal: 1, take: .6, adds: [{ chain: .3, won: 0, left: Infinity, lives: 1 }], text: 'Every clash you win makes your hits stronger, until you lose one.' },
    awake: { deal: 1.1, take: .6, adds: [{ chain: .3, won: 1, left: Infinity, lives: 2 }], text: 'Your hits get stronger now and with every clash you win. One loss does not stop it.' } },
  debt: { name: 'Debt', type: 'paramecia', rarity: 2, omen: 'poison', color: '#8a3b3b', sign: ['...#...', '.#####.', '#..#...', '.####..', '...#..#', '#####..', '...#...'],
    move: { name: 'Borrowed Health', deal: .4, take: .5, heal: 34, adds: [{ burn: 7, left: 2 }], text: 'Restores 34 health, but you pay back 7 in each of the next 2 rounds.' },
    awake: { take: .4, adds: [{ foeBurn: 8, left: 2 }], text: 'Restores 34 health, and they pay it back: 8 in each of the next 2 rounds.' } },
  hinge: { name: 'Hinge', type: 'paramecia', rarity: 1, omen: 'pierce', color: '#6f7f8f', sign: ['##...##', '#.#.#.#', '##.#.##', '...#...', '##.#.##', '#.#.#.#', '##...##'],
    move: { name: 'Turning Point', cost: 2, deal: 1.4, take: .3, adds: [{ turn: 1, left: 4 }], text: 'The next clash you lose within 4 rounds becomes a win.' },
    awake: { cost: 1, deal: .5, take: .6, adds: [{ turn: 2, ties: true, left: 5 }], text: 'Costs less, and the next two clashes you do not win within 5 rounds become wins.' } },

  fog: { name: 'Fog', type: 'logia', rarity: 3, omen: 'blind', color: '#7f8fa3', sign: ['.......', '.####..', '######.', '.......', '.######', '..####.', '.......'],
    move: { name: 'Grey Veil', deal: .5, take: 0, next: 1.2, text: 'Nothing hits you this round, and your next attack is stronger.' },
    awake: { deal: .8, next: 1.6, text: 'Nothing hits you this round, and your next attack is much stronger.' },
    world: ['Escaping from the marines is free, and a retreat costs only 10% of your Berry.', 'Escaping is free, a retreat costs only 10% of your Berry, and you may attack again right away.'] },
  pollen: { name: 'Pollen', type: 'logia', rarity: 3, omen: 'poison', color: '#c2b02c', sign: ['..#.#..', '.#####.', '#.###.#', '.#####.', '#.###.#', '.#####.', '..#.#..'],
    move: { name: 'Spring Breeze', deal: .6, take: .1, adds: [{ heal: 6, left: 3 }], text: 'Restores 6 health in each of the next 3 rounds.' },
    awake: { deal: .7, take: 0, adds: [{ heal: 9, left: 3 }], text: 'Restores 9 health in each of the next 3 rounds.' },
    world: ['New people arrive on islands 25% faster.', 'New people arrive on islands 50% faster.'] },
  salt: { name: 'Salt', type: 'logia', rarity: 3, omen: 'poison', color: '#8fa9b8', sign: ['..###..', '.#.#.#.', '.#####.', '.#...#.', '#.....#', '#.....#', '#######'],
    move: { name: 'Salted Wounds', deal: .7, take: .2, adds: [{ guard: .75, noHeal: true, left: 3 }], text: 'For 3 rounds, they hit 25% weaker and cannot heal.' },
    awake: { deal: .8, take: .1, adds: [{ guard: .8, noHeal: true, left: Infinity }], text: 'For the whole fight, they hit 20% weaker and cannot heal.' } },
  ink: { name: 'Ink', type: 'logia', rarity: 3, omen: 'blind', color: '#5a5f8a', sign: ['...#...', '..#.#..', '..#.#..', '.#...#.', '#.....#', '#.....#', '.#####.'],
    move: { name: 'Open Book', deal: .6, take: .3, force: ['love'], text: 'Next, they play their favorite move, and you know which one.' },
    awake: { deal: .5, take: .5, force: ['love', 'love'], text: 'For 2 rounds, they play their favorite move, and you know which one.' } },
  quicksilver: { name: 'Quicksilver', type: 'logia', rarity: 2, omen: 'pierce', color: '#5c7f9c', sign: ['......#', '..##.#.', '.####..', '.#####.', '..####.', '.#.##..', '#......'],
    move: { name: 'Shifting Metal', deal: 1, take: .4, vs: { cannons: [1.1, 0], cover: [1.7, 0], board: [.7, .4] }, text: 'Strong against cover, safe against cannons, weak against boarding.' },
    awake: { vs: { cannons: [1.3, 0], cover: [1.8, 0], board: [1.2, .2] }, text: 'Adapts to every move: strong against all of them, and hardly anything hits you.' } },
  ash: { name: 'Ash', type: 'logia', rarity: 1, omen: 'crush', color: '#a8432e', sign: ['...#...', '..##...', '..###..', '.#.##.#', '##.####', '#######', '.#####.'],
    move: { name: 'Last Ember', auto: 'ember', rise: 5, text: 'The first time you would sink, you stay afloat with 5 health.' },
    awake: { rise: 15, riseNext: 1.5, text: 'The first time you would sink, you rise with 15 health, and your next attack is stronger.' } },
  aurora: { name: 'Aurora', type: 'logia', rarity: 1, omen: 'steal', color: '#2f9f86', sign: ['#.#.#.#', '#.#.#.#', '#.#.#.#', '.#.#.#.', '.#.#.#.', '..#.#..', '...#...'],
    move: { name: 'Northern Lights', cost: 2, deal: .3, take: 0, sure: 2, text: 'Nothing hits you, and your lookout is right for sure in the next 2 rounds.' },
    awake: { cost: 1, deal: .3, refresh: true, text: 'Costs less: nothing hits you, your lookout is right for sure in the next 2 rounds, and you may use your last other special move again.' } },
};
// Eigenheiten gegnerischer Captains mit einer eigenen Frucht: sie verändern nur den großen Schlag, zu dem sie ausholen
const OMENS = {
  crush: 'Their huge attack hits 25% harder.',
  pierce: 'Cover protects you less from their huge attack.',
  drain: 'If their huge attack hits you, they restore 12 health.',
  blind: 'After their huge attack, your lookout sees nothing for a round.',
  steal: 'If their huge attack hits you, you lose 1 spirit.',
  shell: 'They take only half damage while they gather strength.',
  poison: 'If their huge attack hits you, you lose 5 health in each of the next 3 rounds.',
};

// ---------- Anmeldung als besondere Züge ----------
// Jede Frucht ist ein eigener Zug, erwacht ein zweiter Eintrag. Weil es jede nur einmal gibt, gehört jeder Zug genau einer Person.
// Wer keine eigene Frucht hat, behält den einfachen Zug seiner Art.
const powerMove = person => person.awake ? person.power + 'Awake' : person.power;
for (const type of Object.keys(FRUITS)) SPECIALS[type].has = m => m.fruit === type && !m.power;
for (const [power, { move, awake }] of Object.entries(POWERS)) {
  const base = { cost: move.auto ? 0 : 1, deal: 0, take: 0, ...move, power };
  SPECIALS[power] = { ...base, has: m => m.power === power && !m.awake };
  SPECIALS[power + 'Awake'] = { ...base, ...awake, has: m => m.power === power && !!m.awake };
  // Seastone macht sie wie alle Fruchtzüge teurer, nur nicht die von selbst auslösenden
  if (!move.auto) FRUIT_MOVES.push(power, power + 'Awake');
}
// Vorschlag bei der Auswahl: erwachte zuerst, die übrigen nach den stärksten Zügen
PICK_ORDER.splice(1, 0, ...Object.keys(POWERS).map(power => power + 'Awake'));
PICK_ORDER.splice(PICK_ORDER.indexOf('armament') + 1, 0, ...Object.keys(POWERS));

// ---------- Regeln im Kampf, ohne Anzeige ----------
// Mehrere eigene Früchte in einem Kampf verstärken sich gegenseitig. Damit sie nicht mehr zählen als die ATK, wiegt jede weitere etwas schwerer (SPECIAL_EDGE)
const powerWeight = picks => {
  const powers = picks.filter(id => SPECIALS[id].power), awake = powers.filter(id => id.endsWith('Awake'));
  return picks.length + Math.max(0, powers.length - 1) * .7 + Math.max(0, awake.length - 1) * 1.3;
};
// fight.effects: Wirkungen für die nächsten Runden (left = Runden). Felder: deal (dazu) · guard (mal Schaden an uns) · heal · burn (kostet Health) · foeBurn · noHeal
//   beats { zug: [schlägt auch] } · master: der erste Zug schlägt alles · turn: so viele verlorene Runden werden gewonnen, mit ties auch unentschiedene
//   echo/times · store/held · swing/more/less · chain/won/lives · untilLoss, untilWin: endet mit einer verlorenen oder gewonnenen Runde
// fight.autos: mitgenommene Züge, die von selbst auslösen · fight.omen: Eigenheit des gegnerischen Captains · fight.news: was gerade geschehen ist, für die Anzeige
tune('clash', (result, fight, move) => {
  for (const e of fight.effects) {
    if (e.master === true) e.master = move;
    if (e.master === move || e.beats?.[move]?.includes(fight.plan)) return 'win';
  }
  const hinge = result !== 'win' && fight.effects.find(e => e.turn > 0 && (result === 'lose' || e.ties));
  if (!hinge) return result;
  hinge.turn--;
  fight.news.push('The Hinge turns this round around!');
  return 'win';
});
tune('moveValues', ([deal, take], fight, move) => {
  const { vs, wild, twice } = SPECIALS[move] || {}, roll = () => wild[0] + (wild[1] - wild[0]) * Math.random();
  if (vs?.[fight.plan] && !fight.charging) [deal, take] = vs[fight.plan];
  if (wild) deal = twice ? Math.max(roll(), roll()) : roll();
  for (const e of fight.effects) {
    if (deal > 0) deal += (e.deal || 0) + (e.chain || 0) * (e.won || 0);
    if (e.swing !== undefined) e.swing % 2 ? take *= e.less : deal *= e.more;
    if (e.guard) take *= e.guard;
  }
  if (fight.charging && fight.omen === 'crush') take *= 1.25;
  if (fight.charging && fight.omen === 'pierce' && move === 'cover') take *= 1.4;
  if (fight.charging && fight.omen === 'shell') deal *= .5;
  return [deal, take];
});
// Was von selbst auslöst: gibt true zurück, wenn es geschehen ist
const AUTOS = {
  quills(hit, fight, { back, charges }, result) {
    if (!hit.taken || result !== 'lose' && !(charges && fight.charging)) return false;
    hit.dealt += Math.round(hit.taken * back);
    fight.news.push('They run right into your quills!');
    return true;
  },
  patch(hit, fight, { soften, spread, untilWin }) {
    if (hit.taken <= 25) return false;
    const whole = hit.taken;
    hit.taken = Math.round(whole * soften);
    fight.effects.push({ burn: Math.max(1, Math.round(whole * spread / 4)), left: 4, untilWin });
    fight.news.push('Your Quilt softens the blow.');
    return true;
  },
  wish(hit, fight, { wish }) {
    const left = fight.us + hit.healed - hit.taken;
    if (left >= 30 || left <= 0) return false;
    const heal = wish[Math.random() < .5 ? 0 : 1];
    hit.healed += heal;
    fight.news.push(heal ? `Your Wishbone restores ${heal} health.` : 'Your Wishbone breaks on the wrong side. Nothing happens.');
    return true;
  },
  ember(hit, fight, { rise, riseNext }) {
    if (fight.us + hit.healed - hit.taken > 0) return false;
    hit.taken = fight.us;
    hit.healed = rise;
    if (riseNext) fight.next = Math.max(fight.next, riseNext);
    fight.news.push(`You rise from the ashes with ${rise} health!`);
    return true;
  },
};
tune('hit', (hit, fight, move, result) => {
  const special = SPECIALS[move] || {}, hurt = fight.charging && result !== 'braced' && hit.taken > 0;
  // Wirkungen früherer Runden
  for (const e of [...fight.effects]) {
    e.left--;
    if (e.heal) hit.healed += e.heal;
    if (e.burn) hit.taken += Math.min(e.burn, Math.max(0, fight.us - hit.taken - 1));
    if (e.foeBurn) hit.dealt += e.foeBurn;
    if (e.swing !== undefined) e.swing++;
    if (e.chain && result === 'win') e.won++;
    if (e.chain && result === 'lose' && !--e.lives) e.left = 0;
    if (e.echo && !SPECIALS[move] && hit.dealt) {
      fight.effects.push({ foeBurn: Math.round(hit.dealt * e.echo), left: 1 });
      if (!--e.times) e.left = 0;
    }
    if (e.store) {
      e.held += hit.taken;
      if (!e.left && e.held) { hit.dealt += Math.round(e.held * e.store); fight.news.push('The cork pops!'); }
    }
    if (e.untilLoss && result === 'lose' || e.untilWin && result === 'win') e.left = 0;
  }
  // Der Zug dieser Runde
  if (special.pay) {
    if (special.payStops && fight.us < special.payStops) hit.healed += 10;
    else hit.taken += Math.min(special.pay, Math.max(0, fight.us - hit.taken - 1));
  }
  if (special.spirit && (!special.spiritVs || special.spiritVs === fight.plan && !fight.charging)) fight.spirit = Math.min(SPIRIT_MAX, fight.spirit + special.spirit);
  if (special.force) { fight.force = [...special.force]; fight.lull = !!special.lull; }
  if (special.sure) fight.sure = special.sure;
  if (special.steal) fight.steal = true;
  if (special.refresh) {
    const last = fight.used.findLastIndex(id => id !== move && !SPECIALS[id].auto);
    if (last >= 0) fight.used.splice(last, 1);
  }
  if (special.adds) fight.effects.push(...special.adds.map(e => ({ ...e })));
  // Der große Schlag eines Captains mit eigener Frucht
  if (hurt && fight.omen === 'drain' && !fight.effects.some(e => e.noHeal)) fight.foeHeal = 12;
  if (hurt && fight.omen === 'steal') fight.spirit = Math.max(0, fight.spirit - 1);
  if (hurt && fight.omen === 'poison') fight.effects.push({ burn: 5, left: 3 });
  if (fight.charging && fight.omen === 'blind') fight.blinded = true;
  // Zuletzt, was von selbst auslöst, denn es rechnet mit dem ganzen Schaden
  if (hit.dealt < fight.foe) for (const id of fight.autos || []) if (!fight.used.includes(id) && AUTOS[SPECIALS[id].auto](hit, fight, SPECIALS[id], result)) fight.used.push(id);
  hit.healed = Math.min(hit.healed, 100 - fight.us + hit.taken);
  fight.effects = fight.effects.filter(e => e.left > 0);
  return hit;
});
// Nach der Planung der nächsten Runde: was der Gegner tun muss und was der Ausguck sicher weiß
on('planned', fight => {
  if (fight.foeHeal) { fight.foe = Math.min(100, fight.foe + fight.foeHeal); fight.foeHeal = 0; }
  if (fight.charging && fight.steal) { fight.charging = fight.steal = false; fight.news.push('Your Magpie stole their huge attack!'); }
  if (fight.charging && fight.lull && fight.force?.length) { fight.charging = false; fight.news.push(`${fight.charger} sleeps through the huge attack!`); }
  if (fight.charging) return;
  if (fight.force?.length) {
    const move = fight.force.shift();
    fight.plan = move === 'love' ? fight.love : move;
  } else if (fight.sure) fight.sure--;
  else {
    if (fight.blinded) { fight.hint = pick(MOVE_LIST); fight.trust = 1 / 3; }
    fight.blinded = false;
    return;
  }
  fight.hint = fight.plan;
  fight.trust = 1;
});
// Was gerade wirkt, als kurze Zeilen für das Kampffenster
function effectTexts(fight) {
  const rounds = n => n === Infinity ? '' : ` (${n} ${n === 1 ? 'round' : 'rounds'})`, texts = [];
  for (const e of fight.effects) {
    const text = e.master ? e.master === true ? 'your next move beats everything' : `${MOVES[e.master].name} beats everything`
      : e.beats ? Object.entries(e.beats).map(([move, others]) => `${MOVES[move].name} also beats ${others.map(o => MOVES[o].name).join(' and ')}`).join(', ')
      : e.turn ? `${e.turn === 1 ? 'your next lost clash' : `your next ${e.turn} clashes without a win`} will be won`
      : e.echo ? 'your next normal hit echoes' : e.store ? `${e.held} damage bottled up`
      : e.swing !== undefined ? e.swing % 2 ? `you take ${Math.round((1 - e.less) * 100)}% less` : `you hit ${Math.round((e.more - 1) * 100)}% harder`
      : e.chain ? e.won && `you hit harder thanks to ${e.won} won ${e.won === 1 ? 'clash' : 'clashes'}` : e.foeBurn ? `they lose ${e.foeBurn} health` : e.burn ? `you lose ${e.burn} health`
      : [e.deal && 'you hit harder', e.heal && `+${e.heal} health`, e.guard && `you take ${Math.round((1 - e.guard) * 100)}% less`].filter(Boolean).join(', ');
    if (text) texts.push(text + rounds(e.left));
  }
  return texts;
}
