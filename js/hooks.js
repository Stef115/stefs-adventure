// ---------- Anschlüsse für einzelne Features ----------
// Ein Feature hängt sich mit on(...) an Ereignisse und mit tune(...) an Werte des Spiels. So steht es komplett in seiner
// eigenen Datei und lässt sich entfernen, indem man die Datei und ihr <script>-Tag löscht.
// Ereignisse: game(g) neuer oder geladener Spielstand, fehlende Felder ergänzen · start · tick(ms, now) Spielzeit · step(now, place) gefahrenes Tile
//   dock(island) · win({ place, enemy, gained, view, strength }) strength = ATK der Gegner / eigene · lose({ place, enemy, view, rescue, over }) · deal · hud · crewWindow
//   crewPart(part) ein Bereich des Crew-Fensters soll gezeigt werden · signLights(light, camX, camY) es ist dunkel, light(x, y, r) macht eine Stelle hell
//   close Spiel verlassen, zurück ins Hauptmenü
//   place(place) Fenster einer Insel oder eines Schiffs neu aufgebaut · crown(island) ein Kaiser ist erschienen · miniBase(ctx) Inseln der Minikarte gemalt
//   divisionShip(ctx, n, x, y, w, now) Schiff der Division n auf der Karte gemalt · divisionWon(division, island) Insel von Gegnern erobert
//   divisionOrders(division, deal, parts) Knöpfe im Fenster einer Division auf Wache · divisionMember(division, member, row, back) Zeile eines Mitglieds · commanderChoice(member, row)
//   legend({ person, what }) Legende getroffen, besiegt oder beigetreten: what = met, beaten, joined · retreat({ place, enemy, health }) · leftFight(name) Seite mitten im Kampf geschlossen, name = Gegner · treasure(map, extras) extras darf ergänzt werden
//   rank(rank) Aufstieg · flagRaised(island) Flagge auf einer freien Insel gehisst · leaveSea ein Meer wird für immer verlassen, die Gebiete dort gehören einem noch
//   leaveTown(g, old) die eigene Stadt wird aufgegeben, old = ihr Eintrag in g.oldHomes · newOffers neue Angebote im Black Market · townFolk(ctx, look, now, mood, options) und townDecor(p, fx, charter) Bild der Stadt
//   slot(slot, saved, open, info) belegter Slot im Hauptmenü, open ist sein Knopf und info der Text darin
//   drawWater(ctx, camX, camY, now) auf dem Wasser, unter Inseln und Schiffen · drawMap(ctx, camX, camY, now) unter dem eigenen Schiff · drawOver(ctx, camX, camY, now) über allem · drawMini(ctx, now) · idle(now) kein Fenster offen
//   commanded({ place, won, health, rounds, picks, used, view }) Kampf Runde für Runde entschieden, vor win und lose · planned(fight) nächste Runde geplant · pickRow(row, id, who) Knopf in der Zugauswahl
//   played(fight) Runde im Kampf ausgerechnet, vor der Anzeige · rewound(fight) letzte Runde ungeschehen gemacht · battleBack(g, place, t) Himmel und Meer der Kampfszene gemalt, noch keine Schiffe · clickSea({ x, y }) Klick auf ein Tile ohne Insel und Schiff
// Werte: siehe die Aufrufe von tuned(...)
const listeners = {}, tuners = {};
const on = (event, action) => { (listeners[event] ||= []).push(action); };
const emit = (event, ...data) => { for (const action of listeners[event] || []) action(...data); };
const tune = (name, change) => { (tuners[name] ||= []).push(change); };
const tuned = (name, value, ...data) => (tuners[name] || []).reduce((v, change) => change(v, ...data), value);
// Prüfungen für importierte Spielstände: jede gibt true zurück, wenn ihr Teil in Ordnung ist
const saveChecks = [];
