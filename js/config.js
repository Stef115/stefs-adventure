// ---------- Einstellungen: hier kannst du herumspielen ----------
const VERSION = '0.021';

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
