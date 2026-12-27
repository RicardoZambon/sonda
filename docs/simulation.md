# Simulation

`npm run sim -- <runs> <years>` plays whole voyages without a screen. Each row uses the same seeds, so runs repeat exactly.

## The players

- **careful:** builds before long flights, checks days of water and food, mines ice, turns back when stocks are low.
- **greedy:** always goes for metal and new modules, checks little.
- **careless:** flies outward at once and builds almost nothing.
- **idle:** does nothing in Earth orbit. This tests that the crew can run the ship alone.

Routes and layouts are played by the careful player on normal difficulty.
"spread" puts modules as far apart as possible. "random" uses any allowed place.

## Results

See [the table](simulation-table.md): 6 runs of 11 years per row, 3 years for idle.


## Reading

- **Care pays.** The careful player keeps all six ships on calm and normal, and five of six on hard. A second run with 12 seeds kept 11 of 12 on normal and on hard.
- **Every loss has a cause.** The table names it. For the careful player it is almost always thirst: a long flight with no ice at the end. The map now warns about this before departure.
- **Greed and neglect fail.** The greedy player loses to hunger and thirst after a few years. The careless one lasts about half a year.
- **Layout matters.** Rooms far apart cost walking time. Only half of the "spread" ships survive.
- **No free rest.** The idle ship survives in Earth orbit, but reaches no goal.
- **Routes differ.** The sunward route is the strongest here: most of its ships reach a new world. Belt and rush reach fewer goals. Six runs per row are few, so small differences mean nothing.

## Limits

These are simple programs, not people. No person has balanced the game by playing it. The players were also improved while the game was tuned, so the table shows that a careful way exists. It does not show how hard the game feels.
