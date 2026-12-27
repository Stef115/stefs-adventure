// ---------- Crew-Fenster in drei Seiten: Crew, Schiff und Inseln, Logbuch ----------
// Jedes Feature hängt seinen Bereich wie bisher in das Fenster, hier wird er nur einsortiert. Was niemand kennt, kommt ins Logbuch.
// Die Reiter erscheinen erst, wenn es auf einer zweiten Seite etwas gibt. Bis dahin steht alles untereinander.
// game.crewView = { tab, open: { Bereich: offen? } }: So findet man das Fenster beim nächsten Mal wieder vor, auch nach dem Laden.
const CREW_PAGES = {
  crew: { name: 'Crew', parts: { inventory: $('inventoryTitle'), abilities: $('rolesTitle'), fruits: powerBox, members: $('crewRoom') } },
  ship: { name: 'Ship & islands', parts: { divisions: divisionBox, territories: $('territoriesTitle'), home: homeBox, rooms: $('rooms') } },
  log: { name: 'Logbook', parts: { rank: rankBox, legends: legendTitle, blades: bladesTitle, lords: lordsTitle, forts: busterTitle, ancestors: ancestorBox } },
};
const CREW_OPEN = ['members', 'divisions', 'territories'];      // von Anfang an offen
const crewTabs = element('div', 'homeTabs crewTabs'), crewParts = {};
crewTabs.setAttribute('aria-label', 'Pages of the crew window');
$('crewStats').after(crewTabs);
for (const [id, page] of Object.entries(CREW_PAGES)) {
  page.box = element('div', 'crewPage');
  for (const [name, inside] of Object.entries(page.parts)) {
    const part = inside.closest('details') || inside;
    if (part.tagName === 'DETAILS') { crewParts[name] = part; part.dataset.part = name; }
    page.box.append(part);
  }
  $('crewPanel').append(page.box);
  page.tab = button(page.name, true, () => { playSound('click'); openCrewPage(id); $('crewPanel').scrollTop = 0; });
  crewTabs.append(page.tab);
}
CREW_PAGES.log.box.append(...$('crewPanel').querySelectorAll(':scope > details'));

const freshCrewView = () => ({ tab: 'crew', open: {} });
on('game', g => { g.crewView ??= freshCrewView(); });
saveChecks.push(({ crewView }) => !!crewView && Object.hasOwn(CREW_PAGES, crewView.tab) && !!crewView.open && Object.entries(crewView.open).every(([name, open]) => name.length <= 20 && typeof open === 'boolean'));
on('start', () => { for (const [name, part] of Object.entries(crewParts)) part.open = game.crewView.open[name] ?? CREW_OPEN.includes(name); });
$('crewPanel').addEventListener('toggle', e => {
  const { part } = e.target.dataset, { open } = e.target;
  if (!game || !part || (game.crewView.open[part] ?? CREW_OPEN.includes(part)) === open) return;
  game.crewView.open[part] = open;
  unsaved = true;
}, true);

function openCrewPage(id) {
  if (game.crewView.tab !== id) { game.crewView.tab = id; unsaved = true; }
  drawCrewPages();
}
function drawCrewPages() {
  const filled = id => [...CREW_PAGES[id].box.querySelectorAll('details')].some(part => !part.hidden), ids = Object.keys(CREW_PAGES).filter(filled), tabs = ids.length > 1;
  const chosen = ids.includes(game.crewView.tab) ? game.crewView.tab : 'crew';
  crewTabs.hidden = !tabs;
  for (const [id, { box, tab }] of Object.entries(CREW_PAGES)) {
    box.hidden = tabs && id !== chosen;
    tab.hidden = !ids.includes(id);
    tab.classList.toggle('chosen', id === chosen);
    tab.setAttribute('aria-pressed', id === chosen);
  }
  CREW_PAGES.ship.tab.classList.toggle('warning', attackedIslands().length > 0);
}
on('crewWindow', drawCrewPages);
on('crewPart', part => { const page = Object.entries(CREW_PAGES).find(([, { box }]) => box.contains(part)); if (page) openCrewPage(page[0]); });
