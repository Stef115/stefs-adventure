# Stefs Adventure

A simple 2D open-world sailing game for the browser, inspired by the world of One Piece.
Name your crew, set sail in one of four oceans and find your way to the Grand Line.

**Current version:** 0.021 ([patch notes](PATCH_NOTES.txt))

## Features

- **Open world:** a top-down map of 201 × 153 tiles with four oceans: North Blue, East Blue, West Blue and South Blue.
- **Red Line and Grand Line:** they split the oceans. The Red Line is solid rock, and nobody can cross the Calm Belt next to the Grand Line.
- **Reverse Mountain:** the turquoise passage in the middle of the map and the only way onto the Grand Line. Its current carries you east, and there is no way back.
- **Routes and Log Pose:** pick one of four routes on the Grand Line. Your Log Pose always points to the next island on it, and islands on the other routes turn grey.
- **Stay on course:** if you sail too far from your route, the sea turns grey and foggy and you get a warning.
- **Bubblegrove Archipelago:** the island at the eastern end, where all four routes meet, right in front of the Red Line.
- **Merrow Deep:** an island in a tunnel under the Red Line. The world is round, so the tunnel leaves the map on the right and comes out on the left, in the New World with four more routes.
- **Last Laugh Island:** the final island, where all routes of the New World meet.
- **191 islands:** almost all with random names and positions, new in every save. Islands are one to four tiles big, and your ship stops for a moment when it lands.
- **Your crew:** choose a crew name and create your main character, the captain.
- **Berry:** the currency. You start with a random amount between 0 and 1,000,000.
- **Three save slots:** the game saves automatically.
- **Minimap:** shows your ship, all islands and your route.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Sail (hold to keep moving) |
| Sail onto an island | Open the island window |
| Click an island | Open the island window from a distance |
| Click your ship | Open the crew window |
| `X` in a window | Close it |
| `Menu` button | Save and return to the save slots |

## Installation

You need a computer with a keyboard and an up-to-date browser (Chrome, Edge or Firefox). There is nothing else to install, and the game works offline.

1. On the [GitHub page](https://github.com/Stef115/stefs-adventure), click **Code** and then **Download ZIP**.
2. Unzip the file. On Windows, right-click it and choose **Extract All**. The game does not start from inside the ZIP.
3. Open the extracted folder and double-click `index.html`.

If you use Git, you can clone the repository instead:

```
git clone https://github.com/Stef115/stefs-adventure.git
```

While the repository is private, you must be signed in to a GitHub account that has access to it.

### Updating

Download the ZIP again and replace the old files in the same folder. With Git, run `git pull`.

### Your saves

Saves are stored in the browser you play in. They do not move to another browser or computer, and clearing your browser data deletes them.
Keep the game in the same folder, because some browsers tie saves to the file location.
