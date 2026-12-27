// ---------- Eigenheiten starker Gegner: sie verlangen eine passende Antwort ----------
// Je Kampf gilt höchstens eine, sie steht vorher in jedem Fenster. Neue hier eintragen, die Regeln dazu stehen in playRound (js/tactics.js):
//   soft: normale Züge richten so viel weniger Schaden an, bis ein Zug aus breaks (ganzer Kampf) oder opens (nächster Angriff) trifft
//   dearer: diese besonderen Züge kosten 1 Spirit mehr
//   quick: so viel der eigenen ATK zählt im schnellen Kampf, wenn die Crew keine passende Antwort hat
//   counters(own): die passenden Antworten unter den eigenen besonderen Zügen · met(own): Wirkt die Eigenheit nicht oder gibt es eine Antwort?
// Trägt jemand eine Teufelsfrucht, zählt der Eintrag mit dem Namen ihrer Art (bisher nur logia).
const PICKS = 3;                     // so viele besondere Züge nimmt man in einen Kampf mit
const FRUIT_MOVES = Object.keys(FRUITS);
const THREATS = {
  logia: {
    name: 'Logia', soft: .3, breaks: ['armament'], opens: ['archaeologist'], quick: .85,
    counters: own => own.filter(id => id === 'armament' || id === 'archaeologist'),
    met: own => THREATS.logia.counters(own).length > 0,
    text: who => `${who} turns into an element. Cannons, Board and Take cover deal 30% less damage.`,
    short: 'Cannons, Board and Take cover deal 30% less damage.',
    answer: own => own.map(id => id === 'armament' ? 'Armored Strike stops this for the whole fight.' : 'Weak Point stops this for your next attack.').join(' '),
    missing: 'You have no counter: look for Armament Haki or an Archaeologist.',
  },
  seastone: {
    name: 'Seastone', dearer: FRUIT_MOVES, quick: .9,
    counters: own => own.filter(id => !FRUIT_MOVES.includes(id)),
    met: own => !own.length || THREATS.seastone.counters(own).length > 0,
    text: () => 'The marines carry Seastone. Devil Fruit moves cost 1 spirit more.',
    short: 'Devil Fruit moves cost 1 spirit more.',
    answer: own => own.length ? 'Your other special moves work as always.' : 'Your crew has no such moves.',
    missing: 'You have no counter: all your special moves come from Devil Fruits.',
  },
};
// Der Stärkste mit einer passenden Teufelsfrucht bestimmt die Eigenheit, sonst haben Marines ab der Grand Line Seastone
function threatOf(place) {
  if (place.threat !== undefined) return place.threat;      // bringt der Gegner selbst mit (js/seakings.js)
  const { crew } = piratesAt(place), carriers = crew.filter(m => m.fruit && Object.hasOwn(THREATS, m.fruit));
  if (carriers.length) {
    const who = carriers.reduce((best, m) => fullAtk(m) > fullAtk(best) ? m : best);
    return { ...THREATS[who.fruit], id: who.fruit, who: who.name, power: who.power };
  }
  return isMarine(place) && isDeadly(place) ? { ...THREATS.seastone, id: 'seastone', who: '' } : null;
}
// Besondere Züge, die jemand auf dem Schiff beherrscht, oder jemand aus people
const ownSpecials = (people = fighters()) => Object.keys(SPECIALS).filter(id => people.some(SPECIALS[id].has));

// Gewinnchance im schnellen Kampf. Ohne passende Antwort zählt die eigene ATK weniger, und ganz sicher ist der Sieg nie.
// ours und own: ATK und besondere Züge, falls nicht die eigene Crew kämpft
function battleChance(place, ours = attackAtk(place), own = ownSpecials()) {
  const threat = threatOf(place), theirs = defenseAtk(place);
  return tuned('battleChance', !threat || threat.met(own) ? winChance(theirs, ours) : Math.min(WIN_CHANCE_LIMITS[1], winChance(theirs, ours * (threat.quick || 1))), place);
}

// ---------- Anzeige ----------
// Kasten für das Fenster links, die Nachfrage und die Auswahl; ohne Eigenheit leer
// brief: ohne die Erklärung, die im Fenster davor schon stand
function threatBox(place, brief = false) {
  const threat = threatOf(place);
  if (!threat) return tuned('threatBox', [], place);
  const own = ownSpecials(), met = threat.met(own), box = element('div', `threat ${met ? 'met' : ''}`);
  box.append(...pictureOf(threat.id), element('b', '', `${threat.name}:`), ` ${brief ? threat.short : threat.text(threat.who)} `,
    element('span', met ? 'win' : 'loss', met ? threat.answer(threat.counters(own)) : `${threat.missing}${brief || !threat.quick ? '' : ` In a quick battle, only ${Math.round(threat.quick * 100)}% of your ATK counts.`}`));
  return tuned('threatBox', [box], place);
}

// ---------- Auswahl vor dem Kampf Runde für Runde ----------
// game.picks merkt sich je Eigenheit die letzte Auswahl: { none?: [...], logia?: [...], seastone?: [...] }, Schlüssel aus SPECIALS
on('game', g => { g.picks ??= {}; });
saveChecks.push((g, { list }) => !!g.picks && typeof g.picks === 'object' && !list(g.picks)
  && Object.values(g.picks).every(picks => list(picks) && picks.length <= PICKS && picks.every(id => Object.hasOwn(SPECIALS, id))));

// Vorschlag: die letzte Auswahl gegen diese Eigenheit, sonst die letzte ohne. Der Rest wird mit den stärksten aufgefüllt.
const PICK_ORDER = ['conqueror', 'logia', 'armament', 'paramecia', 'zoan', 'weapon', 'shipwright', 'doctor', 'cook', 'archaeologist'];
function suggestPicks(threat, own) {
  const last = threat && game.picks[threat.id], late = id => threat?.dearer?.includes(id) ? 1 : 0;
  const cheapFirst = ids => ids.sort((a, b) => late(a) - late(b)), rest = [...PICK_ORDER, ...own];
  const order = (last ? [...last, ...cheapFirst(rest)] : cheapFirst([...(game.picks.none || []), ...rest])).filter(id => own.includes(id));
  // Eine passende Antwort ist immer dabei, wenn es eine gibt, am liebsten eine für den ganzen Kampf
  const answers = [...(threat?.breaks || []), ...(threat?.opens || [])].filter(id => own.includes(id));
  const picks = [...new Set(order)].slice(0, PICKS);
  return !answers.length || answers.some(id => picks.includes(id)) ? picks : [answers[0], ...picks.slice(0, PICKS - 1)];
}

function chooseMoves(place, start) {
  const own = ownSpecials();
  if (own.length <= PICKS) return start(own);
  const threat = threatOf(place), picks = suggestPicks(threat, own), answers = [...(threat?.breaks || []), ...(threat?.opens || [])];
  const view = element('div', 'picker'), list = element('div', 'picks'), hint = element('p', 'label');
  view.append(...threatBox(place, true), list, hint);
  const rows = own.map(id => {
    const { text, cost } = SPECIALS[id], who = fighters().find(SPECIALS[id].has), dear = !!threat?.dearer?.includes(id);
    const b = button('', true, () => {
      if (picks.includes(id)) picks.splice(picks.indexOf(id), 1);
      else if (picks.length < PICKS) { picks.push(id); playSound('pick'); }
      draw();
    });
    const head = element('b', '', `${specialName(id, who)} ${'●'.repeat(cost + (dear ? 1 : 0))}`);
    head.prepend(moveIcon(id));
    if (answers.includes(id)) head.append(element('span', 'counterTag', 'Counter'));
    if (dear) head.append(element('span', 'dearTag', 'Costs more'));
    b.append(head, element('span', '', text));
    emit('pickRow', b, id, who);
    list.append(b);
    return { id, b };
  });
  function draw() {
    for (const { id, b } of rows) {
      const on = picks.includes(id);
      b.className = on ? 'picked' : '';
      b.setAttribute('aria-pressed', on);
      b.disabled = !on && picks.length >= PICKS;
    }
    const left = PICKS - picks.length;
    hint.textContent = left ? `Pick ${left} more.` : `Click a picked move to swap it. ● is the spirit it costs. ${edgeText(PICKS)}${giftText(tuned('fight', { gifts: {} }, place, picks).gifts)}`;
    const go = $('dialogButtons').firstChild;
    if (go && view.isConnected) go.disabled = left > 0;
  }
  ask({ title: `Pick ${PICKS} special moves`, content: view, mustChoose: true, buttons: [{ label: 'Start the fight', action: () => {
    game.picks[threat?.id || 'none'] = [...picks];
    unsaved = true;
    start(picks);
  } }, { label: 'Back', action: reopenFight }] });
  playSound('picker');
  draw();
}
