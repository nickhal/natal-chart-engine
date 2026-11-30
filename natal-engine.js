/*
  natal-engine.js — MIT-licensed natal chart engine.

  Same interface as the ephemeris calls used by
  the natal chart app: julianDay, calculatePosition, calculateHouses.
  Planet positions come from astronomy-engine (MIT, Don Cross). House systems,
  lunar node and mean Lilith are implemented here from public formulas
  (Meeus, "Astronomical Algorithms", 2nd ed.). No Swiss Ephemeris code is used.

  MIT License

  Copyright (c) 2026 Nick Halphide

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in all
  copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  SOFTWARE.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('astronomy-engine'));
  else { const E = factory(root.Astronomy); root.NatalEngine = E; root.NatalEphemeris = E.Ephemeris; }
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';

  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const n360 = x => ((x % 360) + 360) % 360;
  const JD_J2000 = 2451545.0;

  // Body ids, same numbering the app uses.
  const PLANETS = {
    0: A.Body.Sun, 1: A.Body.Moon, 2: A.Body.Mercury, 3: A.Body.Venus, 4: A.Body.Mars,
    5: A.Body.Jupiter, 6: A.Body.Saturn, 7: A.Body.Uranus, 8: A.Body.Neptune, 9: A.Body.Pluto,
  };
  const MEAN_NODE = 10, TRUE_NODE = 11, MEAN_APOGEE = 12;

  // jd is Julian Day in UT. astronomy-engine time is days since J2000 in UT.
  const timeOf = jd => A.MakeTime(jd - JD_J2000);

  // Rotate an EQJ vector into the true ecliptic of date.
  function toEclipticOfDate(vecEqj, time) {
    const rot = A.Rotation_EQJ_ECT(time);
    return A.RotateVector(rot, vecEqj);
  }
  function lonLat(v) {
    const lon = n360(Math.atan2(v.y, v.x) * R2D);
    const lat = Math.atan2(v.z, Math.hypot(v.x, v.y)) * R2D;
    return { lon, lat, dist: Math.hypot(v.x, v.y, v.z) };
  }

  // Apparent geocentric ecliptic longitude of date (light time + aberration + nutation).
  function planetLonLat(jd, id) {
    const t = timeOf(jd);
    const v = A.GeoVector(PLANETS[id], t, true);
    return lonLat(toEclipticOfDate(v, t));
  }

  // Nutation in longitude (deg), read from the EQJ->ECT minus EQJ->mean-ecliptic-of-date difference.
  function trueObliquity(time) {
    // Rotation EQD -> ECT is a rotation about x by the true obliquity.
    const r = A.Rotation_EQD_ECT(time).rot;
    return Math.atan2(r[2][1], r[1][1]) * R2D;
  }

  // Osculating (true) lunar node from the Moon's geocentric state vector.
  function trueNode(jd) {
    const t = timeOf(jd);
    const s = A.GeoMoonState(t);
    const p = toEclipticOfDate(new A.Vector(s.x, s.y, s.z, t), t);
    const v = toEclipticOfDate(new A.Vector(s.vx, s.vy, s.vz, t), t);
    const hx = p.y * v.z - p.z * v.y, hy = p.z * v.x - p.x * v.z;
    return n360(Math.atan2(hx, -hy) * R2D);
  }

  // Nutation in longitude (deg), IAU 1980 leading terms (Meeus ch. 22).
  function nutationLon(jd) {
    const T = (jd - JD_J2000) / 36525;
    const om = (125.04452 - 1934.136261 * T) * D2R;
    const L = (280.4665 + 36000.7698 * T) * D2R, Lp = (218.3165 + 481267.8813 * T) * D2R;
    return (-17.20 * Math.sin(om) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lp) + 0.21 * Math.sin(2 * om)) / 3600;
  }

  // Mean ascending node (Meeus 47.7), apparent (with nutation).
  function meanNode(jd) {
    const T = (jdTT(jd) - JD_J2000) / 36525;
    return n360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441 - T ** 4 / 60616000 + nutationLon(jd));
  }

  // Mean lunar apogee ("Black Moon Lilith"): mean perigee (Meeus 47.7) + 180,
  // taken on the mean lunar orbit and projected onto the ecliptic, apparent.
  const MOON_INCL = 5.1453964 * D2R;
  function meanApogee(jd) {
    const T = (jdTT(jd) - JD_J2000) / 36525;
    const perigee = 83.3532465 + 4069.0137287 * T - 0.0103200 * T * T - T * T * T / 80053 + T ** 4 / 18999000;
    const node = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441 - T ** 4 / 60616000;
    const u = (perigee + 180 - node) * D2R; // argument of the apogee from the node, in the orbit plane
    const onEcliptic = node + Math.atan2(Math.sin(u) * Math.cos(MOON_INCL), Math.cos(u)) * R2D;
    return n360(onEcliptic + nutationLon(jd));
  }

  function jdTT(jd) { return timeOf(jd).tt + JD_J2000; }

  function longitudeOf(jd, id) {
    if (id in PLANETS) return planetLonLat(jd, id);
    if (id === TRUE_NODE) return { lon: trueNode(jd), lat: 0, dist: 0 };
    if (id === MEAN_NODE) return { lon: meanNode(jd), lat: 0, dist: 0 };
    if (id === MEAN_APOGEE) return { lon: meanApogee(jd), lat: 0, dist: 0 };
    throw new Error('Unsupported body id ' + id);
  }

  // ---------- houses ----------
  // ARMC (deg), true obliquity (deg) for a UT jd and east longitude.
  function armcEps(jd, geoLon) {
    const t = timeOf(jd);
    return { armc: n360(A.SiderealTime(t) * 15 + geoLon), eps: trueObliquity(t) };
  }
  // Ecliptic longitude of the point with right ascension ra (deg) on the ecliptic.
  const raToLon = (ra, eps) => n360(Math.atan2(Math.sin(ra * D2R), Math.cos(ra * D2R) * Math.cos(eps * D2R)) * R2D);
  const decOfLon = (lon, eps) => Math.asin(Math.sin(eps * D2R) * Math.sin(lon * D2R)) * R2D;

  function mcOf(armc, eps) { return raToLon(armc, eps); }
  function ascOf(armc, eps, lat) {
    const a = armc * D2R, e = eps * D2R, f = lat * D2R;
    let asc = n360(Math.atan2(Math.cos(a), -(Math.sin(a) * Math.cos(e) + Math.tan(f) * Math.sin(e))) * R2D);
    // Near the poles the formula can return the descendant: keep the ascendant in the eastern half after the MC.
    if (n360(asc - mcOf(armc, eps)) > 180) asc = n360(asc + 180);
    return asc;
  }

  // Placidus intermediate cusp. above=true for houses 11/12 (fraction of the
  // diurnal semi-arc from the MC), false for 2/3 (fraction of the nocturnal
  // semi-arc from the IC). Returns NaN where the cusp does not exist (polar).
  function placidusCusp(armc, eps, lat, frac, above) {
    const tf = Math.tan(lat * D2R);
    let ra = armc + (above ? frac * 90 : 180 - frac * 90), lon = raToLon(ra, eps);
    for (let i = 0; i < 100; i++) {
      const x = tf * Math.tan(decOfLon(lon, eps) * D2R);
      if (!(Math.abs(x) < 1)) return NaN;
      const ad = Math.asin(x) * R2D; // ascensional difference
      ra = above ? armc + frac * (90 + ad) : armc + 180 - frac * (90 - ad);
      const next = raToLon(ra, eps);
      const diff = Math.abs(((next - lon + 540) % 360) - 180);
      lon = next;
      if (diff < 1e-9) break;
    }
    return lon;
  }

  function housesPlacidus(armc, eps, lat) {
    // Inside the polar circles Placidus is undefined for part of the day; use Porphyry there (same rule as Swiss Ephemeris).
    if (Math.abs(lat) >= 90 - eps) return housesPorphyry(armc, eps, lat);
    const asc = ascOf(armc, eps, lat), mc = mcOf(armc, eps);
    const c11 = placidusCusp(armc, eps, lat, 1 / 3, true), c12 = placidusCusp(armc, eps, lat, 2 / 3, true);
    const c2 = placidusCusp(armc, eps, lat, 2 / 3, false), c3 = placidusCusp(armc, eps, lat, 1 / 3, false);
    // Safety net: if a cusp still has no solution, fall back to Porphyry.
    if (![c11, c12, c2, c3].every(isFinite)) return housesPorphyry(armc, eps, lat);
    const cusps = [0, asc, c2, c3, n360(mc + 180), n360(c11 + 180), n360(c12 + 180),
      n360(asc + 180), n360(c2 + 180), n360(c3 + 180), mc, c11, c12];
    return { cusps, ascendant: asc, mc, armc };
  }

  // Porphyry: each quadrant between the angles split into three equal parts.
  function housesPorphyry(armc, eps, lat) {
    const asc = ascOf(armc, eps, lat), mc = mcOf(armc, eps), ic = n360(mc + 180);
    const q1 = n360(ic - asc) / 3, q2 = n360(mc - ic) / 3; // asc->ic (houses 1-3), ic->dsc (houses 4-6)
    const c2 = n360(asc + q1), c3 = n360(asc + 2 * q1), c5 = n360(ic + (180 - 3 * q1) / 3), c6 = n360(ic + 2 * (180 - 3 * q1) / 3);
    const cusps = [0, asc, c2, c3, ic, c5, c6, n360(asc + 180), n360(c2 + 180), n360(c3 + 180), mc, n360(c5 + 180), n360(c6 + 180)];
    return { cusps, ascendant: asc, mc, armc };
  }

  function housesWholeSign(armc, eps, lat) {
    const asc = ascOf(armc, eps, lat), mc = mcOf(armc, eps), start = Math.floor(asc / 30) * 30;
    const cusps = [0];
    for (let i = 0; i < 12; i++) cusps.push(n360(start + i * 30));
    return { cusps, ascendant: asc, mc, armc };
  }

  function housesEqual(armc, eps, lat) {
    const asc = ascOf(armc, eps, lat), mc = mcOf(armc, eps);
    const cusps = [0];
    for (let i = 0; i < 12; i++) cusps.push(n360(asc + i * 30));
    return { cusps, ascendant: asc, mc, armc };
  }

  // ---------- public API ----------
  class Ephemeris {
    async init() { return this; }
    version() { return 'natal-engine 1.0 (MIT, astronomy-engine ' + (A.VERSION || '2.1') + ')'; }

    // Gregorian calendar date + decimal hours (UT) -> Julian Day (Meeus 7.1).
    julianDay(year, month, day, hour = 0) {
      let y = year, m = month;
      if (m <= 2) { y -= 1; m += 12; }
      const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
      return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + hour / 24 + b - 1524.5;
    }

    // Returns { longitude, latitude, distance, longitudeSpeed } in degrees and deg/day.
    calculatePosition(jd, body) {
      const h = 1 / 1440; // one minute, central difference
      const p = longitudeOf(jd, body), a = longitudeOf(jd - h, body).lon, b = longitudeOf(jd + h, body).lon;
      let d = b - a; if (d > 180) d -= 360; if (d < -180) d += 360;
      return { longitude: p.lon, latitude: p.lat, distance: p.dist, longitudeSpeed: d / (2 * h) };
    }

    // system: 'P' Placidus, 'W' whole sign, 'E' equal. cusps[1..12], like Swiss.
    calculateHouses(jd, lat, lon, system = 'P') {
      const { armc, eps } = armcEps(jd, lon);
      if (system === 'W') return housesWholeSign(armc, eps, lat);
      if (system === 'E') return housesEqual(armc, eps, lat);
      if (system === 'P') return housesPlacidus(armc, eps, lat);
      throw new Error('Unsupported house system ' + system);
    }
  }

  return { Ephemeris, n360 };
});
