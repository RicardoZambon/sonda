# Simulation

`npm run sim -- <runs> <years>` plays whole voyages without a screen. Each row uses the same seeds, so runs repeat exactly.

## The players

- **careful:** builds before long flights, checks days of water and food, mines ice, turns back when stocks are low.
- **greedy:** always goes for metal and new modules, checks little.
- **careless:** flies outward at once and builds almost nothing.
- **idle:** does nothing in Earth orbit. This tests that the crew can run the ship alone.

The first twelve rows follow the classic route: the Moon, Mars, the belt, Jupiter, Saturn, and out.
Routes and layouts are played by the careful player. Routes are played on normal and on hard.
"spread" puts modules as far apart as possible. "random" uses any allowed place.

| Route | Stops before the edge |
|---|---|
| classic | Moon, Mars, Psyche, Ceres, Callisto, Titan, Saturn |
| belt | Moon, Vesta, Ceres, Saturn, Titan |
| sunward | Moon, Mercury, Mars, Titan, Saturn |
| jupiter | Moon, Mars, Callisto, Ganymede, Saturn |
| outer | Moon, Mars, Callisto, Titania, Uranus |
| rush | Moon, Callisto, Saturn, Titan |

## Results

See [the table](simulation-table.md): 6 runs of 11 years per row, 3 years for idle.

## Reading

Each route has a reason and a price:

- **Sunward** is the fastest: another world after about five years. It has the largest dose on hard, about 3,500 mSv. A dose above 1,500 mSv makes people fall ill more often.
- **Jupiter** is steady: about six years, and most goals of the short routes. The planet throws the ship outward.
- **Outer** takes about as long as Jupiter. It leaves the Sun with twice the helium-3, enough for more stitches without a way back.
- **Belt** takes about seven years. It is the driest way out: on hard one ship of six died of thirst.
- **Classic** is the slowest, about eight years. It mines most, reaches most goals and lost no ship at any level.
- **Rush** saves little and risks much. Few ships were ready for a star, and thirst took one of six on normal and two of six on hard.

More:

- **Care pays.** The careful player keeps every ship on the classic route. Greedy and careless players lose almost all.
- **Every loss has a cause.** For the careful player it is always thirst: a long flight with no ice at the end. The map warns about this before departure.
- **No free rest.** The idle ship survives in Earth orbit, but reaches no goal.
- **Layout is no longer a trap.** Spread ships did as well as close ones here. Neighbours change speed and mood, and seldom decide a voyage. One random ship of six died of thirst.

Six runs per row are few. A difference of one ship means nothing.

## What the first table got wrong

An earlier table gave the sunward route 83% and the classic route 33%. Three faults of the rules and of the players caused most of it:

- Goals had a fixed order. A ship that skipped a region never got the goal of a new world.
- The careful player waited for ever when a detour had already brought it to its next stop.
- It went to the shelter too late in a storm, and then the whole crew was ill at once.

After that, the regions got their gains and risks.

## Limits

These are simple programs, not people. No person has balanced the game by playing it. The players were also improved while the game was tuned, so the table shows that a careful way exists. It does not show how hard the game feels.
