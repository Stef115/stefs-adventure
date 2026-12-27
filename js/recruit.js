// Neue Leute aufnehmen: überall, wo jemand mitkommen will, lässt sich gleich die Crew umstellen,
// und wer neu ist, kann auch direkt in eine Division gehen.

// ---------- Direkt in eine Division ----------
const canEnlist = division => !isLocked(division) && !divisionIsFull(division);
// Die erste Person in einer leeren Division führt sie
function enlist(division, person) {
  if (!canEnlist(division)) return;
  const { name, atk, role, haki, fruit, weapon, power, legend } = person;
  division.members.push(legend ? person : { name, atk, role, haki, fruit, ...(weapon && { weapon }), ...(power && { power }) });
  division.order ||= guardOrder();
}
const enlistChoices = person => game.divisions.filter(canEnlist).map(division => ({
  division, label: division.members.length ? `${divisionName(division)}: +${fullAtk(person).toLocaleString('en-US')} ATK` : `Lead your ${divisionName(division)}`,
  result: `${division.members.length ? 'Joined' : 'Leads'} your ${divisionName(division)}`, add: p => enlist(division, p),
}));

// ---------- Die eigene Crew umstellen, ohne das Fenster zu verlassen ----------
// changed() zeichnet das Fenster neu. Zurück kommt eine Funktion, die den aktuellen Kasten liefert:
// welche Listen offen sind und wessen Degradierung noch bestätigt werden muss, bleibt dabei erhalten.
// folded: auch bei vollem Schiff erst einmal zugeklappt, weil darunter noch die Neuen stehen. makeRoom() klappt auf und springt hin.
function crewManager(changed, folded = false) {
  let confirming = null;
  const opened = new Map();
  const act = action => () => { confirming = null; action(); changed(); };
  function part(id, title, open, rows) {
    const box = element('details', 'managePart'), list = element('ul', 'members');
    box.open = opened.has(id) ? opened.get(id) : open;
    box.append(element('summary', '', title), ...(rows.length ? [list] : []));
    // der Klick kommt vor dem Umschalten
    box.firstChild.addEventListener('click', () => opened.set(id, !box.open));
    list.append(...rows);
    return box;
  }
  function row(member, buttons, note = '') {
    const li = memberRow(member, false), deal = element('div', 'manageButtons');
    deal.append(...buttons);
    li.append(deal);
    if (note) li.append(element('p', 'warning', note));
    return li;
  }
  // Zweiter Klick zur Sicherheit
  function demoteButton(member, action) {
    const sure = confirming === member;
    return button(sure ? 'Really?' : `Demote: ${fullAtk(member).toLocaleString('en-US')} to ${lowerTierAtk(member)} ATK`, true, () => {
      confirming = sure ? null : member;
      if (sure) action();
      changed();
    });
  }
  const demoteNote = member => confirming === member ? `They cannot be promoted again.${demoteLoss(member)}` : '';
  function shipRow(member) {
    const buttons = [];
    if (postable().includes(member)) buttons.push(...game.divisions.filter(canPost).map(d => button(`To ${divisionName(d)}`, true, act(() => postMember(d, member)))));
    if (maySendHome(member)) buttons.push(button('Send home', true, act(() => sendHome(member))));
    if (!member.legend) buttons.push(demoteButton(member, () => demote(member)));
    return row(member, buttons, demoteNote(member));
  }
  function divisionRow(division, member) {
    if (member.sworn) return row(member, []);
    const buttons = [button('To your ship', !isLocked(division) && mayBoard(member), act(() => fetchMember(division, member)))];
    if (canDemoteIn(division, member)) buttons.push(demoteButton(member, () => demoteInDivision(division, member)));
    return row(member, buttons, demoteNote(member));
  }
  let shown = null;
  const draw = () => {
    const box = shown = element('div', 'crewManager'), { members } = game.crew, full = crewIsFull(), mates = byStrength(members).slice(1);
    box.append(part('ship', `Your ship: ${members.length} of ${currentShip().crew} places taken`, full && !folded, mates.map(shipRow)),
      ...game.divisions.filter(d => d.members.length).map(d => part(divisionName(d), `${divisionName(d)}: ${seatsTaken(d)} of ${SHIPS[d.ship].crew} places taken${isLocked(d) ? ', away' : ''}`, false, d.members.map(m => divisionRow(d, m)))),
      ...(game.shore.waiting.length ? [part('home', `Waiting${game.home ? ` in ${game.home.name}: ${waitingText()} places taken` : ': ' + game.shore.waiting.length}`, false, game.shore.waiting.map(m => row(m, waitingButtons(m, act))))] : []));
    if (full) box.prepend(element('p', 'warning', `Your ship is full. Make room here: ${[game.divisions.length && 'send somebody to a Division', game.home && `let them wait in ${game.home.name}`, 'turn somebody into a lower tier member'].filter(Boolean).join(', or ')}.${game.divisions.length || game.home ? '' : ' With a Division or a home port, you could also send them there.'}`));
    // Waffe eines Degradierten: aufgeräumt wird, sobald dieses Fenster zu ist (askToTidy in js/bag.js)
    if (bagUsed() > game.bag) box.append(element('p', 'warning', `Your inventory is too full (${bagText()}). You choose what to keep as soon as you close this window.`));
    return box;
  };
  draw.makeRoom = () => {
    opened.set('ship', true);
    changed();
    shown.scrollIntoView({ block: 'start' });
  };
  return draw;
}
// Ein offenes Fenster neu zeichnen, ohne dass es nach oben springt
function redrawDialog(show) {
  const { scrollTop } = $('dialog');
  show();
  $('dialog').scrollTop = scrollTop;
}
