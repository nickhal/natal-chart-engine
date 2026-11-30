# Natal Chart Engine (MIT)

A natal chart calculation engine, plus a ready-made offline natal chart app, that you can use anywhere, including paid, closed-source software. Everything is MIT-licensed.

- **[Live app](https://nickhal.github.io/natal-chart-engine/)** · **[index.html](index.html)** is the whole app in one file (2.9 MB, 1.3 MB zipped). Open it in any browser and it works offline: city search, chart wheel, planets, houses, aspects. Nothing you enter leaves the page.
- **[natal-engine.js](natal-engine.js)** is the calculation engine on its own (10 KB, plus [Astronomy Engine](https://github.com/cosinekitty/astronomy) at 113 KB; 49 KB gzipped together).

## What it calculates

- Sun, Moon, Mercury to Pluto: apparent geocentric tropical longitude and daily speed (retrograde when negative)
- True (osculating) and mean lunar node, mean Lilith (lunar apogee)
- Houses: Placidus (Porphyry inside the polar circles), whole sign, equal; Ascendant and MC

## Use the engine

```js
// Browser: load astronomy.browser.min.js, then natal-engine.js
const eph = new NatalEngine.Ephemeris();
// Node: npm i astronomy-engine, then
// const { Ephemeris } = require('./natal-engine.js'); const eph = new Ephemeris();

const jd = eph.julianDay(1990, 1, 1, 12.0);          // UT date and decimal hours
const sun = eph.calculatePosition(jd, 0);            // { longitude, latitude, distance, longitudeSpeed }
const houses = eph.calculateHouses(jd, 51.5085, -0.1257, 'P'); // { cusps[1..12], ascendant, mc }
```

Body ids: 0 Sun, 1 Moon, 2 Mercury, 3 Venus, 4 Mars, 5 Jupiter, 6 Saturn, 7 Uranus, 8 Neptune, 9 Pluto, 10 mean node, 11 true node, 12 mean Lilith. House systems: `'P'` Placidus, `'W'` whole sign, `'E'` equal.

## Accuracy

Checked against Swiss Ephemeris output on 514 charts (1900–2050, latitudes ±75°):

| | Worst difference |
|---|---|
| Planets | 0.31′ |
| True node | 0.94′ |
| Mean Lilith | 0.01′ |
| Ascendant, MC, house cusps | 0.01′ |

1′ is 1/60 of a degree, so charts read the same to the minute. Run the check yourself with `npm install && npm test`.

The engine contains no Swiss Ephemeris code or data. Swiss Ephemeris output was used only as test numbers.

## Licenses

| Part | License |
|---|---|
| natal-engine.js, the app code | MIT (this repo) |
| Astronomy Engine, Don Cross (inlined in index.html) | MIT |
| City list, [GeoNames](https://www.geonames.org) (inlined in index.html) | CC BY 4.0: keep the credit |
| Fonts: Inter, Instrument Serif (inlined in index.html) | SIL Open Font License 1.1 |

Keep the copyright notices at the top of the two engine scripts when you ship them.
