# Sonda

A village builder in one ship. You leave Earth with five people and travel outward through the real Solar System, then to the near stars.
The game speaks Portuguese and English.

## Play

Open `dist/index.html` in a browser. It is one file. It needs no server and no network.

1. Open the map, choose the Moon and depart.
2. Something breaks on the way. The panel on the left says what is wrong and who takes care of it.
3. At the Moon, build a probe bay, launch a probe and mine ice.
4. The next goal is always on the patch with the dashed border.
5. After Mars the way is yours. Each region gives something and asks for something.
6. At another star you can write a page of the atlas, light a lighthouse, and one day leave a second village.

Time stops when something important happens. The voyage is saved in the browser by itself. The menu has three more slots and a file for backup.

### What helps

- Compare the days of water and food with the days of the flight. The map does this before you depart.
- Two greenhouses feed five people. They need light or a reactor.
- Panels give a quarter of the power at twice the distance.
- Mine ice whenever you can. It becomes water.
- Before you build, look at the signs on the free places. A noisy room beside the beds costs sleep.
- In a storm send everyone to the shelter. One storm in the open makes the whole crew ill.
- Give each duty to someone. Three dots mean "responsible". No dots mean "never".

### Keys

Space: pause. 1 to 5: speed. T: crew. C: build. M: map. D: journal. Arrows and Enter: choose a place on the ship. Esc: close. The mouse and touch do everything too.

## Work on it

Node 24 or newer.

```
npm install
npm run dev      # development server
npm run check    # types, tests and build
npm run sim      # simulated players, about a minute
npm run data     # download the source data again
```

- `src/engine`: the rules. No screen code, no clock, one seeded random generator inside the saved state.
- `src/ui`: the screen, in Vue. All art and sound is made in code.
- `src/sim`: the simulated players.
- `src/data`: real positions and stars.

## Documents

- [Design](docs/design.md)
- [Data: sources, licences, errors](docs/data.md)
- [Simulation results](docs/simulation.md)
- [Checks by hand: sound, files, touch, new players](docs/checks.md)

## Data credits

NASA/JPL Horizons and JPL planetary position tables. NASA Exoplanet Archive. HYG Database by David Nash, CC BY-SA 4.0.
