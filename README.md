# Stefs Adventure

A simple 2D open-world sailing game for the browser, inspired by the world of One Piece.
Name your crew, set sail in one of four oceans and find your way to the Grand Line.

**Current version:** 0.011 ([patch notes](PATCH_NOTES.txt))

## Features

- **Open world:** a top-down map of 201 × 141 tiles with four oceans: North Blue, East Blue, West Blue and South Blue.
- **Red Line and Grand Line:** they split the oceans. The Red Line is solid rock, and nobody can cross the Calm Belt next to the Grand Line.
- **Reverse Mountain:** the turquoise passage in the middle of the map. It is the only way onto the Grand Line.
- **164 islands:** placed at random with their own names, new in every save.
- **Your crew:** choose a crew name and create your main character.
- **Three save slots:** the game saves automatically.
- **Minimap:** shows your ship, all islands and the passage.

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
