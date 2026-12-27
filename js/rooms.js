// ---------- Räume auf dem Schiff: wenige Plätze, teure Räume ----------
// game.rooms = [{ type, used? }], jede Art höchstens einmal. game.extraRoom: der zusätzliche Platz auf der Galleon ist gekauft.
// Ein neuer Raum braucht nur einen Eintrag in ROOMS: price, text (in der Werft) und status(room) => [Elemente] im Crew-Fenster.
// Freiwillig: refit = Preis zum Herrichten, wenn room.used gesetzt ist, leaving() = Warnung vor dem Ersetzen, removed() = aufräumen.
const ROOM_SLOTS = [0, 1, 1];        // Plätze je Schiff, Reihenfolge wie SHIPS
const EXTRA_ROOM_PRICE = 1e9;        // zweiter Platz, nur auf dem größten Schiff
const ROOMS = {
  dojo: {
    name: 'Dojo', price: 500e6, text: 'Somebody with Haki teaches it to another member. Both miss your fights until the training is over.',
    status: () => dojoStatus(),
    leaving: () => game.lesson ? ' The training there ends, and its progress is lost.' : '',
    removed: () => endLesson(),
  },
  sickbay: {
    name: 'Sick bay', price: 300e6, refit: 200e6, text: 'Saves your whole crew once after a deadly defeat, before your potions or your Doctor. After that, it needs a refit.',
    status: room => [room.used ? element('p', 'warning', 'Used up. Refit it at a shipyard.') : element('p', '', 'Ready. It saves your whole crew after your next deadly defeat.')],
  },
};
const LESSON_WINS = 5;               // so viele gewonnene Kämpfe dauert ein Training ...
const LESSON_STRENGTH = .15;         // ... gegen Gegner mit mindestens so viel von der ATK, mit der man gerade kämpft. Höher findet eine starke Crew kaum noch Übungsgegner.
const LESSON_HAKI = ['armament', 'observation'];      // Conqueror's kann man nicht lernen

const hasRoom = type => game.rooms.find(room => room.type === type);
const roomSlots = g => tuned('roomSlots', ROOM_SLOTS[g.shipLevel] + (g.extraRoom ? 1 : 0), g);

on('game', g => {
  g.rooms ||= [];
  g.extraRoom ??= false;
  g.lesson ??= null;
});
saveChecks.push((g, { list, num }) => {
  if (!list(g.rooms) || g.rooms.length > roomSlots(g) || typeof g.extraRoom !== 'boolean' || g.extraRoom && g.shipLevel < SHIPS.length - 1) return false;
  if (!g.rooms.every((room, n) => !!room && Object.hasOwn(ROOMS, room.type) && g.rooms.findIndex(r => r?.type === room.type) === n)) return false;
  if (!g.lesson) return true;
  const { haki, won } = g.lesson, pupils = role => g.crew.members.filter(m => m.lesson === role), [teachers, students] = [pupils('teacher'), pupils('student')];
  return LESSON_HAKI.includes(haki) && num(won) && Number.isInteger(won) && won < LESSON_WINS && g.rooms.some(r => r.type === 'dojo') && g.crew.members.length > 2
    && teachers.length === 1 && students.length === 1 && !!teachers[0].haki?.includes(haki) && !students[0].haki?.includes(haki);
});

// ---------- Werft ----------
// Räume kosten mit der Werft im eigenen Hafen weniger (js/homeport.js)
const roomPrice = price => Math.round(shipPrice({ price: tuned('roomPrice', price) }));
const canPay = price => game.berry >= roomPrice(price);
function payShipyard(price) {
  playSound('coin');
  game.berry -= roomPrice(price);
}
// old: Raum, der dafür weichen muss
function buildRoom(type, old) {
  if (hasRoom(type) || !tuned('roomOpen', true, type) || !canPay(ROOMS[type].price) || (old ? !game.rooms.includes(old) : game.rooms.length >= roomSlots(game))) return;
  payShipyard(ROOMS[type].price);
  if (old) {
    game.rooms[game.rooms.indexOf(old)] = { type };
    ROOMS[old.type].removed?.();
  } else game.rooms.push({ type });
  playSound('build', .3);
  showToast(`Your ship now has a ${ROOMS[type].name.toLowerCase()}!`);
  afterDeal();
}
function askToReplace(type, old) {
  releaseKeys();
  const { name, price } = ROOMS[type], before = ROOMS[old.type];
  ask({
    title: `Replace your ${before.name.toLowerCase()}?`,
    text: `The ${name.toLowerCase()} costs ${formatBerry(roomPrice(price))}. Your ${before.name.toLowerCase()} is gone for good, and you get no Berry back.${before.leaving?.() || ''}`,
    buttons: [{ label: 'Yes, replace it', action: () => buildRoom(type, old) }, { label: 'No, keep it' }],
  });
}
function refitRoom(room) {
  const { name, refit } = ROOMS[room.type];
  if (!room.used || !canPay(refit)) return;
  payShipyard(refit);
  delete room.used;
  playSound('build', .3);
  showToast(`Your ${name.toLowerCase()} is ready again!`);
  afterDeal();
}
function buyExtraRoom() {
  if (game.extraRoom || game.shipLevel < SHIPS.length - 1 || !canPay(EXTRA_ROOM_PRICE)) return;
  payShipyard(EXTRA_ROOM_PRICE);
  game.extraRoom = true;
  showToast('Your ship now has space for one more room!');
  afterDeal();
}
tune('service', (content, service) => service === 'shipyard' ? [...content, ...roomOffers()] : content);
function roomOffers() {
  const slots = roomSlots(game), cost = price => formatBerry(roomPrice(price)), title = element('h3', '', 'Ship rooms');
  if (!slots) return [title, element('p', '', `Your ship is too small for rooms. A ${SHIPS[ROOM_SLOTS.findIndex(n => n)].name} has space for one.`)];
  const parts = [title, element('p', '', `In use: ${game.rooms.length} of ${slots}${hasRole('shipwright') ? ' (all prices are lower thanks to your Shipwright)' : ''}`)];
  for (const [type, { name, price, refit, text }] of Object.entries(ROOMS)) {
    if (!tuned('roomOpen', true, type)) continue;
    const room = hasRoom(type), head = element('div', 'personHead'), deal = element('div', 'deal');
    head.append(...pictureOf(type), element('b', 'personName', name), element('div', 'atk', room ? room.used ? 'Used up' : 'On board' : game.rooms.length < slots ? '' : cost(price)));
    if (room?.used) deal.append(button(`Refit: ${cost(refit)}`, canPay(refit), () => refitRoom(room)));
    if (!room && game.rooms.length < slots) deal.append(button(`Build: ${cost(price)}`, canPay(price), () => buildRoom(type)));
    else if (!room) deal.append(...game.rooms.map(old => button(`Replace your ${ROOMS[old.type].name.toLowerCase()}`, canPay(price), () => askToReplace(type, old))));
    const box = element('div', 'room');
    box.append(head, element('p', '', text), ...(deal.children.length ? [deal] : []));
    parts.push(box);
  }
  if (game.shipLevel === SHIPS.length - 1 && !game.extraRoom && tuned('extraRoomOffer', true)) {
    const deal = element('div', 'deal');
    deal.append(button(`Space for one more room: ${cost(EXTRA_ROOM_PRICE)}`, canPay(EXTRA_ROOM_PRICE), buyExtraRoom));
    parts.push(deal);
  }
  return parts;
}

// ---------- Crew-Fenster ----------
on('crewWindow', () => {
  const slots = roomSlots(game);
  $('rooms').hidden = !slots;
  $('rooms').replaceChildren(element('summary', '', `Ship rooms (${game.rooms.length} of ${slots})`), ...(game.rooms.length
    ? game.rooms.flatMap(room => [titled(pictureOf(room.type)[0] || '', element('b', '', ROOMS[room.type].name)), ...ROOMS[room.type].status(room)])
    : [element('p', '', 'None yet. You can build one at a shipyard.')]));
  const pair = trainees();
  for (const row of $('crewMembers').children) {
    const { member } = row;
    if (pair?.includes(member)) row.querySelector('.role').append(member.lesson === 'teacher' ? ' (teaching)' : ' (learning)');
  }
});
on('hud', () => { if (trainees()) $('hudAtk').append(element('div', '', '2 in training')); });

// ---------- Dojo ----------
// game.lesson = { haki, won } oder null, die beiden haben member.lesson 'teacher' und 'student'.
// member.taught: hat schon unterrichtet oder selbst im Dojo gelernt und darf deshalb nie (wieder) unterrichten.
// Gibt [Lehrer, Schüler] zurück oder null. Sonst fehlt einer, oder es wäre niemand mehr zum Kämpfen da.
function trainees() {
  if (!game.lesson) return null;
  const { members } = game.crew, pair = ['teacher', 'student'].map(role => members.find(member => member.lesson === role));
  return pair.every(Boolean) && members.length > 2 ? pair : null;
}
// Beide fehlen nur im Kampf: ihre ATK, ihre besonderen Züge und ihr Observation Haki. Ihre Rollen wirken an Bord weiter.
tune('fighters', members => {
  const pair = trainees();
  return pair ? members.filter(member => !pair.includes(member)) : members;
});
tune('rematchText', text => trainees() ? `${text} The two in your dojo count too: ${fullCrewAtk().toLocaleString('en-US')} ATK.` : text);
tune('demoteText', (text, member) => trainees()?.includes(member) ? `${text} The training in your dojo ends, and its progress is lost.` : text);
function endLesson() {
  game.lesson = null;
  for (const member of game.crew.members) delete member.lesson;
}
// Jemand wurde degradiert oder ist gestorben
on('deal', () => {
  if (!game.lesson || trainees()) return;
  endLesson();
  showToast('The training in your dojo is over, because somebody is missing.', 6000);
  afterDeal();
});

const canTeach = (member, haki) => !member.taught && !!member.haki?.includes(haki) && game.crew.members.some(other => canLearn(other, haki, member));
const canLearn = (member, haki, teacher) => member !== teacher && !member.haki?.includes(haki);
function dojoStatus() {
  const pair = trainees(), deal = element('div', 'deal'), { members } = game.crew;
  if (pair) {
    const { haki, won } = game.lesson, [teacher, student] = pair, bar = element('div', 'trainingBar'), fill = element('div');
    fill.style.width = won / LESSON_WINS * 100 + '%';
    bar.append(fill);
    deal.append(button('Stop the training', true, askToStop));
    return [
      element('p', '', `${teacher.name} teaches ${student.name} ${HAKI_NAMES[haki]} Haki: ${won} of ${LESSON_WINS} battles`), bar,
      element('p', 'label', `Only wins against pirates or marines with at least ${Math.ceil(crewAtk() * LESSON_STRENGTH).toLocaleString('en-US')} ATK count. Both miss your fights: with them, your crew has ${fullCrewAtk().toLocaleString('en-US')} ATK.`), deal,
    ];
  }
  const ready = members.length > 2 && members.some(m => LESSON_HAKI.some(haki => canTeach(m, haki)));
  deal.append(button('Start a training', ready, askForTeacher));
  return [element('p', '', 'Nobody is training.'), deal, ...(ready ? [] : [element('p', 'label', members.length > 2
    ? 'You need somebody with Armament or Observation Haki and somebody who can still learn it. Everybody teaches only once, and nobody who learned here can teach.'
    : 'You need at least three members, so that somebody can still fight.')])];
}
function askForTeacher() {
  releaseKeys();
  const list = element('ul', 'members');
  game.crew.members.forEach((member, n) => {
    const kinds = LESSON_HAKI.filter(haki => canTeach(member, haki));
    if (!kinds.length) return;
    const row = memberRow(member, n === 0), choices = element('div', 'lessons');
    choices.append(...kinds.map(haki => button(HAKI_NAMES[haki], true, () => askForStudent(member, haki))));
    row.append(choices);
    list.append(row);
  });
  ask({
    title: 'Who should teach Haki?', content: list, buttons: [{ label: 'Cancel' }],
    text: 'Everybody can teach only once. Choose what they should teach.',
  });
}
function askForStudent(teacher, haki) {
  const list = element('ul', 'members');
  game.crew.members.forEach((member, n) => {
    if (!canLearn(member, haki, teacher)) return;
    const row = memberRow(member, n === 0);
    row.append(button(`+${(member.atk * 2 ** (member.haki?.length || 0)).toLocaleString('en-US')} ATK`, true, () => askToTrain(teacher, member, haki)));
    list.append(row);
  });
  ask({
    title: `Who should learn ${HAKI_NAMES[haki]} Haki?`, content: list, buttons: [{ label: 'Back', action: askForTeacher }, { label: 'Cancel' }],
    text: `${teacher.name} will teach them. Whoever learns Haki in the dojo can never teach it.`,
  });
}
function askToTrain(teacher, student, haki) {
  const rest = crewAtk(game.crew.members.filter(member => member !== teacher && member !== student));
  ask({
    title: 'Start the training?',
    text: `${teacher.name} teaches ${student.name} ${HAKI_NAMES[haki]} Haki. Both miss your fights until you have won ${LESSON_WINS} battles against pirates or marines with at least ${LESSON_STRENGTH * 100}% of your ATK. `
      + `Until then, your crew fights with ${rest.toLocaleString('en-US')} instead of ${crewAtk().toLocaleString('en-US')} ATK.`,
    buttons: [{ label: 'Start', action: () => startLesson(teacher, student, haki) }, { label: 'Cancel' }],
  });
}
function startLesson(teacher, student, haki) {
  if (game.lesson || !hasRoom('dojo') || game.crew.members.length < 3 || !canTeach(teacher, haki) || !canLearn(student, haki, teacher)) return;
  endLesson();                       // falls noch alte Einträge da sind
  teacher.lesson = 'teacher';
  student.lesson = 'student';
  game.lesson = { haki, won: 0 };
  playSound('magic');
  showToast('The training has begun!');
  afterDeal();
}
function askToStop() {
  releaseKeys();
  const [teacher] = trainees();
  ask({
    title: 'Stop the training?',
    text: `The progress is lost: ${game.lesson.won} of ${LESSON_WINS} battles. Both fight with you again, and ${teacher.name} can still teach later.`,
    buttons: [{ label: 'Yes, stop', action: () => { endLesson(); afterDeal(); } }, { label: 'No, keep training' }],
  });
}
on('win', ({ view, strength }) => {
  const pair = trainees();
  if (!pair) return;
  const { lesson } = game, [teacher, student] = pair;
  if (strength < LESSON_STRENGTH) return view.append(element('p', 'label', 'They were too weak to help the training in your dojo.'));
  lesson.won++;
  unsaved = true;
  if (lesson.won < LESSON_WINS) view.append(element('p', '', `Training in your dojo: ${lesson.won} of ${LESSON_WINS} battles`));
  else {
    student.haki = Object.keys(HAKI_NAMES).filter(haki => haki === lesson.haki || student.haki?.includes(haki));
    teacher.taught = student.taught = true;
    endLesson();
    playSound('trained', 1.4);
    view.append(element('p', 'win masterful', `The training is over: ${student.name} learned ${HAKI_NAMES[lesson.haki]} Haki and now has ${fullAtk(student).toLocaleString('en-US')} ATK! Both fight with you again.`));
  }
  afterDeal();
});

// ---------- Krankenstation ----------
const sickbayReady = () => { const room = hasRoom('sickbay'); return !!room && !room.used; };
tune('rescue', by => sickbayReady() ? 'sickbay' : by);
tune('nobodyDies', safe => safe || sickbayReady());      // in den Ozeanen, ohne dabei verbraucht zu werden
tune('lossWarning', (text, place) => isDeadly(place) && sickbayReady() ? ` Lose and they take ${berryAtRisk()}, but your sick bay saves everybody. After that, it needs a refit.` : text);
on('lose', ({ rescue, view }) => {
  if (rescue !== 'sickbay') return;
  hasRoom('sickbay').used = true;
  playSound('rescue', 1);
  view.append(element('p', '', 'Your sick bay saved everybody. It is used up now, so refit it at a shipyard.'));
  afterDeal();
});
