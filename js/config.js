// ---------- Einstellungen: hier kannst du herumspielen ----------
const VERSION = '0.03';

const MAP_W = 201, MAP_H = 153;      // Kartengröße in Tiles (ungerade, damit es eine Mitte gibt)
const TILE = 32;                     // Tile-Größe in Pixeln
const STEP_MS = 110;                 // Dauer eines Schritts (kleiner = schneller)
const ISLAND_STOP_MS = 500;          // so lange bleibt man beim Anlegen an einer Insel stehen
const START_BERRY_MAX = 1000000;     // Startgeld: zufällig zwischen 0 und diesem Wert
const RED_HALF = 4;                  // Red Line: 4 Tiles links und rechts der Mitte
const GRAND_HALF = 10;               // Grand Line: 10 Tiles über und unter der Mitte
const CALM = 3;                      // Dicke des Calm Belts
const EDGE_RED = 5;                  // Red Line am linken und rechten Kartenrand (nur an der Grand Line)
const ISLANDS_PER_OCEAN = 35;
const ROUTE_LANES = [-8, -3, 3, 8];  // Routen der Grand Line: Abstand zur Mitte in Tiles
const ROUTE_NAMES = ['Top route', 'Upper middle route', 'Lower middle route', 'Bottom route'];
const ROUTE_LENGTH = 6;              // Inseln pro Route und Hälfte
const OFF_COURSE_START = 3;          // ab so vielen Tiles neben der Route wird es grau ...
const OFF_COURSE_FULL = 8;           // ... und ab hier ist es ganz grau
const ISLAND_GAP = 4;                // Mindestabstand zwischen Inseln
const ISLAND_SIZES = [1, 1, 1, 1, 1, 2, 2, 2, 3, 4];     // Größe in Tiles, wird zufällig gezogen

const NAMES = {
  nw: 'North Blue', ne: 'East Blue', sw: 'West Blue', se: 'South Blue',
  grand: 'Grand Line', newWorld: 'New World', pass: 'Reverse Mountain',
  gate: 'Bubblegrove Archipelago',      // hier treffen sich alle Routen der ersten Hälfte
  deep: 'Merrow Deep',                  // Insel im Tunnel unter der Red Line
  final: 'Last Laugh Island',          // letzte Insel, hier enden alle Routen der New World
};
const OCEAN = 0, GRAND = 1, CALM_BELT = 2, RED = 3, PASS = 4, TUNNEL = 5;
const COLORS = ['#2f86d6', '#123f8c', '#c4ecfb', '#b5532f', '#2fb3bd', '#0a1f3d'];

// ---------- Bausteine für Inselnamen (im Spiel ist alles Englisch) ----------
const ISLAND_SINGLE = [
  'Karabasta', 'Morgania', 'Zanpuro', 'Tortellia', 'Kurohama', 'Bellamira', 'Drumhold', 'Syrupia',
  'Ohanami', 'Portacielo', 'Rakuzan', 'Mokomoa', 'Gyojima', 'Alubarra', 'Zephyria', 'Taijara',
  'Lunaria', 'Wanokami', 'Punkoro', 'Dressalia', 'Skypeira', 'Enigma', 'Logdown', 'Baratello',
  'Kokoyama', 'Amazuri', 'Thrillhaven', 'Jayara', 'Elbara', 'Totoland Reef', 'Hachinoko', 'Vespera',
];
const ISLAND_FRONT = [
  'Fog', 'Thunder', 'Coconut', 'Skull', 'Lantern', 'Coral', 'Rum', 'Seagull', 'Cannon', 'Pearl',
  'Bone', 'Crescent', 'Sugar', 'Monkey', 'Anchor', 'Ember', 'Seashell', 'Raven', 'Orange', 'Walrus',
];
const ISLAND_BACK = [
  'Harbor', 'Reef', 'Atoll', 'Bay', 'Island', 'Rock', 'Watch', 'Village', 'Cape', 'Isle', 'Garden', 'Keep',
];
const ISLAND_OF = [
  'a Thousand Bells', 'Sleeping Giants', 'Lost Hats', 'Singing Crabs', 'the Seven Winds',
  'Tired Pirates', 'Red Sails', 'Dancing Skeletons', 'Forgotten Kings', 'Flying Fish',
  'Hungry Seagulls', 'Silent Drums', 'the Last Lantern', 'Laughing Monkeys', 'Broken Swords',
];

// ---------- Schiffe: Größe in Tiles, Plätze in der Crew, Preis in der Werft ----------
const SHIPS = [
  { name: 'Sloop', w: 1, h: 1, crew: 5 },
  { name: 'Caravel', w: 2, h: 1, crew: 10, price: 20e6 },
  { name: 'Galleon', w: 2, h: 2, crew: 20, price: 100e6 },
];

// ---------- Leute und Kampf ----------
const CAPTAIN_ATK = 10;
// Preis zum Anheuern: starke Leute kosten überproportional mehr (10 ATK ~160k, 50 ~1,8 Mio, 100 ~5 Mio, 400 ~40 Mio)
const hirePrice = atk => Math.round(5000 * atk ** 1.5 * (.8 + Math.random() * .4) / 1000) * 1000;
// ATK [von, bis] am Anfang und am Ende eines Gebiets, dazwischen steigt es gleichmäßig
const ATK_RANGES = {
  ocean: { start: [5, 50], end: [5, 50] },
  grand: { start: [40, 60], end: [70, 100] },
  newWorld: { start: [80, 120], end: [140, 200] },
};
const PEOPLE_BY_SIZE = { 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [4, 5] };     // Anzahl Leute je Inselgröße
const FAMILY_NAMES = [
  'Kurogane', 'Arashi', 'Tsukino', 'Hayase', 'Shirogami', 'Kazehara', 'Onimaru', 'Takanami', 'Isonami',
  'Kumagiri', 'Raijima', 'Shiomura', 'Tetsuba', 'Hoshizaki', 'Minazuki', 'Oborozuki', 'Sazanami', 'Yamikawa',
  'Kitsunebi', 'Amagiri', 'Fujinami', 'Umigami', 'Samejima', 'Tatsumaki', 'Kagemori', 'Hinokawa',
];
const GIVEN_NAMES = [
  'Haruto', 'Renji', 'Sora', 'Kaito', 'Daichi', 'Ryoma', 'Shiro', 'Genta', 'Takeru', 'Hibiki', 'Jinta',
  'Goro', 'Kanata', 'Masaru', 'Raizo', 'Tenma', 'Akane', 'Hinata', 'Yuzuki', 'Sayuri', 'Kohana', 'Mio',
  'Natsumi', 'Rin', 'Tsubaki', 'Chiyo', 'Ayame', 'Kaede', 'Botan', 'Umeko',
];
const CHANCE_OF_D = .06;             // so oft trägt jemand ein geheimnisvolles D. im Namen

// ---------- Fremde Schiffe ----------
const OCCUPIED_CHANCE = .15;          // so viele Inseln sind von Piraten eingenommen (rot)
const SHIPS_PER_OCEAN = 12, SHIPS_PER_GRAND_HALF = 12;
const SHIP_CREW = [[1, 5], [4, 10], [8, 20]];        // Crewgröße [von, bis] je Schiffstyp (Reihenfolge wie SHIPS)
const SHIP_TYPES = { ocean: [0, 0, 0, 1], grand: [0, 1, 1, 2], newWorld: [1, 2, 2] };      // wird zufällig gezogen
const SHIP_BERRY = { ocean: [0, 10e6], grand: [1e6, 50e6], newWorld: [10e6, 100e6] };
const BERRY_RARITY = 3;              // je höher, desto seltener sind große Beträge (1 = alles gleich wahrscheinlich)
const PIRATES_FRONT = [
  'Crimson', 'Black', 'Golden', 'Howling', 'Drunken', 'Silent', 'Rusty', 'Laughing', 'Cursed', 'Iron',
  'Wandering', 'Hungry', 'Burning', 'Frozen', 'Lucky', 'Midnight',
];
const PIRATES_BACK = [
  'Crab', 'Lantern', 'Fox', 'Anchor', 'Shark', 'Crane', 'Tiger', 'Lotus', 'Kraken', 'Raven', 'Dragon', 'Skull',
];

// ---------- Schiffskampf ----------
const BATTLE_MS = 2600;              // Dauer der Kampfanimation
const DEATH_CHANCE = .2;             // so oft stirbt nach einer Niederlage ein Mitglied (nie der Captain)
// Wie stark ein ATK-Vorteil zählt: 1,2-mal so stark gewinnt zu 71 %, 1,5-mal zu 88 %, doppelt so stark zu 97 %
const FIGHT_EXPONENT = 5;
// Wie wenig man von Schwächeren lernt: halb so starke Gegner bringen (1/2)^2 = ein Viertel ihrer ATK
const LEARN_EXPONENT = 2;
const WIN_CHANCE_LIMITS = [.01, .99];
// Chance, dass ein besiegter Pirat mitkommen will: stark = selten (5 ATK 57 %, 50 ATK 36 %, 100 ATK 22 %, 200 ATK 8 %, 400 ATK 1 %)
const joinChance = atk => .6 * Math.exp(-atk / 100);
const HOME_ADVANTAGE = .25;          // so viel stärker kämpfen Piraten auf ihrer eingenommenen Insel

// ---------- Poneglyphs ----------
const PONEGLYPH_CHANCE = .06;        // so viele Inseln haben einen; Fähigkeiten kommen später

// ---------- Haki ----------
// Jede Art verdoppelt die ATK einer Person (alle drei zusammen also mal 8).
const HAKI_NAMES = { armament: 'Armament', observation: 'Observation', conqueror: 'Conqueror\'s' };
const HAKI_CHANCE = { ocean: .005, grand: .03, newWorld: .2 };      // je einzeln für Armament und Observation
const CONQUEROR_CHANCE = .05;        // nur für Leute, die schon beide anderen haben ...
const CONQUEROR_MIN_ATK = 100;       // ... und mindestens so viel eigene ATK (ohne Haki)

// ---------- Teufelsfrüchte ----------
// Jede Person kann höchstens eine haben. Der Bonus kommt nach dem Haki dazu, wird also nicht verdoppelt.
const FRUITS = {
  zoan: { name: 'Zoan', atk: 50, weight: 40 },
  paramecia: { name: 'Paramecia', atk: 50, weight: 45 },
  logia: { name: 'Logia', atk: 100, weight: 15 },
};
const FRUIT_CHANCE = { ocean: .01, grand: .05, newWorld: .12 };
const SHOP_FRUIT_CHANCE = .06;       // so viele Shops verkaufen eine unbekannte Frucht
const SHOP_FRUIT_PRICE = [8e6, 12e6];

// ---------- Lower tier members (im Code: deckhands) ----------
// Degradierte Mitglieder: nur noch eine Anzahl mit wenig ATK, brauchen keinen Platz auf dem Schiff und lernen nichts dazu
const deckhandAtk = atk => (atk >= 100 ? 3 : atk >= 40 ? 2 : 1);
