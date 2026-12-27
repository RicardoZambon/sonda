# Data

All data was downloaded on 2026-12-27. The game holds a small copy and uses no network.

## Sources

| What | Source | Terms |
|---|---|---|
| Planet orbits | [JPL approximate positions](https://ssd.jpl.nasa.gov/planets/approx_pos.html), the table for 3000 BC to 3000 AD | US government work, credit asked |
| Moons, asteroids, comets, dwarf planets | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | US government work, credit asked |
| Star positions | [HYG Database](https://github.com/astronexus/HYG-Database) | CC BY-SA 4.0 |
| Exoplanets, and their stars | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) | Free use, credit asked |

This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.

`src/data/stars.json` is adapted from the HYG Database and is shared under CC BY-SA 4.0.

## Known, estimated, invented

The game shows one of three marks. The mark is also in the data.

- **Known:** sizes, distances, orbits, positions on the date, near stars in 3D, confirmed exoplanets, light by distance.
- **Estimated:** the size of most exoplanets, the plasma drive, the routes, and resources that science only expects.
- **Invented:** the Needle, the crew, the amounts in each mine, everything that exists on worlds of other stars, and the ice field at each star.

## Position error

The tests compare the orbit code with Horizons. The error is the angle seen from the star, or from the planet for a moon.

Planets, largest error from 2040 to 2060:

| Mercury | Venus | Earth | Mars | Jupiter | Saturn | Uranus | Neptune |
|---|---|---|---|---|---|---|---|
| 0.001° | 0.007° | 0.005° | 0.04° | 0.11° | 0.32° | 0.15° | 0.03° |

Small bodies follow a fixed ellipse from January 2040. The pull of the planets is not in it, so the error grows:

| Body | 2045 | 2050 | 2060 |
|---|---|---|---|
| Ceres | 0.18° | 0.19° | 0.12° |
| Pallas | 0.09° | 0.43° | 3.1° |
| Vesta | 0.06° | 0.22° | 0.57° |
| Hygiea | 0.37° | 2.4° | 0.45° |
| Psyche | 0.10° | 0.49° | 2.8° |
| Eros | 0.01° | 0.10° | 0.58° |
| Bennu | 0.16° | 0.44° | 3.6° |
| Ryugu | 0.07° | 0.81° | 4.7° |
| Chiron | 0.05° | 0.20° | 0.79° |
| Pluto, Halley, Eris, Haumea, Makemake, Sedna, Quaoar, Arrokoth | under 0.06° | under 0.11° | under 0.18° |

Moons move on circles. After five years most are within 1.1°. The worst are Mimas 22°, Titan 6°, Miranda 5°, the Moon 4° and Phobos 3°.

## Corrections

The archive gives wrong distances for Lalande 21185 and Luyten's star. The game uses the Hipparcos values from HYG there.
The two stars of Alpha Centauri, and of 61 Cygni, share one distance. Separate measured distances would pull them too far apart.
Proxima d has the year 2022, when it was announced. HD 219134 d and f have a radius estimated from the mass, because the archive value is only a lower limit.
HYG gives visual brightness. The game uses total light, from the archive or from rounded published values.

## Traits of the stars

The traits are known from published work. How much each one changes the ship is chosen for the game.

| Trait | Stars |
|---|---|
| Flares | Proxima, Wolf 359, UV Ceti, Ross 154, Ross 248, YZ Ceti, Kruger 60 |
| Disc of dust | Epsilon Eridani, Tau Ceti, Gliese 581, HD 20794 |
| Few flares | Barnard, Ross 128, Teegarden, Lacaille 9352 |
| Few metals | Barnard, Tau Ceti, Kapteyn, HD 20794 |
| Many metals | Gliese 876, HD 219134, Van Maanen's star (metals from fallen rocks) |
| Bright | Sirius, Procyon, Altair |
| White dwarf | Van Maanen's star |

Barnard's star can flare too, but rarely for its kind. A star with no entry has no trait in the game. That does not mean that it has none in the sky.

## Simplifications

- Each exoplanet has its real distance and period, but its place on the orbit is invented. Its orbit is a circle.
- Stars do not move during the game.
- The ice field at each star is invented, so that no star is a dead end. It holds enough helium for the way out.
- Bodies on the ship view have invented surface marks.

## Download again

`npm run data -- small`, `npm run data -- horizons` and `npm run data -- stars` fetch the files. `node scripts/build-stars.mjs` builds the star file.
