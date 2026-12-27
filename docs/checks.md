# Checks by hand

These were done in a desktop browser. A real phone and real loudspeakers were not used.

## Sound

The sounds were rendered offline at 48 kHz. Loudness follows ITU-R BS.1770, for two equal channels.

| Sound | Peak, dBFS | Loudness, LUFS | Loudest moment, LUFS | Clipped samples |
|---|---|---|---|---|
| Hum of the ship | -25.4 | -33.5 | -33.4 | 0 |
| Good news | -18.0 | -26.3 | -24.6 | 0 |
| Alarm | -19.1 | -27.8 | -26.0 | 0 |
| Decision | -18.8 | -28.7 | -26.4 | 0 |
| Tap | -26.5 | -43.1 | -40.5 | 0 |
| A usual minute | -15.9 | -32.7 | -23.6 | 0 |
| All sounds at once | -12.6 | -28.0 | -20.7 | 0 |
| 40 alarms in 2 seconds | -10.8 | -18.9 | -17.8 | 0 |

Nothing clips. The sounds are quiet beside music or video, which is the aim.

## Files

- A downloaded save opens again and gives the same file when it is downloaded once more.
- Saves of versions 1 and 2 open and play on. The test suite holds five of them.
- A text file, a save of a newer version and a damaged save are refused, each with its own text.

## Touch at 360 px

Sent as touch events to the page at 360 by 740 px.

- Every tab fits the width.
- Tap opens a room and a person. A tap on a marked place starts a building.
- Drag moves the ship and opens nothing. Pinch zooms.
- The way from the map to a departure works.
- The five speed buttons are the smallest targets: 44 px high, but narrow.

## New players

Two simulated newcomers played the built file. They knew only what the screen said.

- **First:** stopped on day 49, on the way to Mars. It was lost on nine points. Panels opened in the middle of a list, the goal opened the wrong world, and rewards came without a word.
- **Second, after the fixes:** reached Mars on day 136 with every person alive. It always knew the next step. It found that the power sheet added wrong numbers, that the price of saving mode was hidden, and that a full battery in flight said nothing about power at the destination.

The points of the second test are fixed too. No third newcomer has tried the result, and no person has.
