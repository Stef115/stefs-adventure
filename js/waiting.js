// ---------- Auf der Heimatinsel warten ----------
// Wer gerade keinen Platz an Bord hat, wartet mit Waffe, Haki, Frucht und Rolle in der eigenen Stadt (game.shore.waiting).
// Die Plätze sind begrenzt und wachsen mit den Gebäuden. Wartende sind keine Bewohner: Gebäudestufen brauchen besiegte Captains.
// Wer ein Gebäude geleitet hat und nicht an Bord passt, bekommt immer einen Platz, siehe goAshore in js/ashore.js.
const WAITING_START = 5;             // dazu einer je Gebäudestufe
const waitingRoom = () => WAITING_START + Object.keys(TOWN).reduce((sum, type) => sum + townLevel(type), 0);
const canWait = () => !!game.home && game.shore.waiting.length < waitingRoom();
const waitingText = () => `${game.shore.waiting.length} of ${waitingRoom()}`;
function sendHome(member) {
  if (!canWait() || fighters().length < 2 || !postable().includes(member)) return;
  game.crew.members = game.crew.members.filter(m => m !== member);
  goAshore(member);
  showToast(`${member.name} now waits in ${game.home.name}.`);
  afterDeal();
}
const maySendHome = member => canWait() && fighters().length > 1 && postable().includes(member);
function fromHome(member, division) {
  if (!game.shore.waiting.includes(member) || !canEnlist(division)) return;
  leaveShore(member);
  delete member.mate;
  division.members.push(member);
  division.order ||= guardOrder();
  afterDeal();
}

// ---------- Wer neu mitkommen will: alle Wege außer dem eigenen Schiff ----------
// done: Rest eines Satzes, der mit dem Namen beginnt
const recruitChoices = person => [
  ...enlistChoices(person).map(choice => ({ ...choice, done: `joined your ${divisionName(choice.division)}` })),
  ...(canWait() ? [{
    label: `Wait in ${game.home.name}`, result: `Waits in ${game.home.name} until you need them`, done: `now waits in ${game.home.name}`,
    add: ({ name, atk, role = null, haki = [], fruit = null, weapon, power }) => goAshore({ name, atk, role, haki, fruit, ...(weapon && { weapon }), ...(power && { power }) }),
  }] : []),
];
tune('tierGuide', guide => {
  if (!game.home) return guide;
  const box = element('div', canWait() ? 'tierWait' : 'tierWait full');
  box.append(element('b', '', `Wait in ${game.home.name}`), element('p', '', 'They keep all their ATK, role and powers, but do not fight until you call them.'), element('p', 'tierPlace', `${canWait() ? 'Needs a place there' : 'No place left'}: ${waitingText()} taken`));
  guide.append(box);
  return guide;
});

// ---------- Fenster ----------
// Knöpfe für jemanden, der wartet. act legt um den Klick, was das Fenster danach braucht.
function waitingButtons(person, act = action => action) {
  const board = button('To your ship', mayBoard(person), act(() => comeAboard(person)));
  if (board.disabled) board.title = crewIsFull() ? 'Your ship is full.' : `${LEGENDS_ABOARD} legends are aboard, and no ship holds more.`;
  return [board, ...game.divisions.filter(canEnlist).map(d => button(`To ${divisionName(d)}`, true, act(() => fromHome(person, d))))];
}
function manageRow(person, buttons) {
  const li = memberRow(person, false), deal = element('div', 'manageButtons');
  deal.append(...buttons);
  li.append(deal);
  return li;
}
function waitingList() {
  const { waiting } = game.shore, list = element('ul', 'members');
  list.append(...[...waiting].sort(strongestFirst).map(person => manageRow(person, waitingButtons(person))));
  return waiting.length ? [list] : [];
}
let sendOpen = false;
function waitingView() {
  const mates = postable().sort(strongestFirst), send = element('details', 'managePart'), list = element('ul', 'members');
  send.open = sendOpen;
  send.append(element('summary', '', 'Send somebody from your ship'), mates.length && fighters().length > 1 ? list : element('p', 'label', 'Nobody aboard is free. Your captain always stays on your ship.'));
  send.firstChild.onclick = () => { sendOpen = !send.open; };
  list.append(...mates.map(m => manageRow(m, [button('Send home', maySendHome(m), () => sendHome(m))])));
  return [element('h3', '', `Crew waiting here: ${waitingText()}`),
    element('p', 'label', `They keep everything and need no room on your ship. Every building level adds one place. Only residents, not your crew, count for new buildings.`), ...waitingList(), send];
}
on('crewWindow', () => {
  if (!game.home) return;
  for (const row of $('crewMembers').children) {
    if (!row.member || !maySendHome(row.member)) continue;
    const b = button('Send home', true, () => sendHome(row.member));
    b.className = 'demote';
    b.title = `${row.member.name} waits in ${game.home.name} until you need them`;
    b.setAttribute('aria-label', `Send home: ${row.member.name}`);
    row.querySelector('.atk').append(b);
  }
});
