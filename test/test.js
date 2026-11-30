// Compares natal-engine.js against reference.json (numbers produced by the
// original Swiss Ephemeris build). Tolerances in arcminutes.
const { Ephemeris, n360 } = require('../natal-engine.js');
const ref = require(process.argv[2]||'./reference.json');
const TOL = { body: 2, node: 5, lilith: 5, angle: 2, cusp: 2 };
const s = new Ephemeris();
const am = (a, b) => Math.abs(((a - b + 540) % 360) - 180) * 60;

let fail = 0; const worst = {};
const note = (k, v) => { worst[k] = Math.max(worst[k] || 0, v); };
for (const c of ref.cases) {
  const u = new Date(c.utc);
  const hour = u.getUTCHours() + u.getUTCMinutes() / 60 + u.getUTCSeconds() / 3600;
  const jd = s.julianDay(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(), hour);
  const errs = [];
  for (const b of c.bodies) {
    const p = s.calculatePosition(jd, b.id);
    const d = am(n360(p.longitude), b.lon);
    const kind = b.id === 11 ? 'node' : b.id === 12 ? 'lilith' : 'body';
    note(kind === 'body' ? b.name : kind, d);
    if (d > TOL[kind]) errs.push(`${b.name} ${d.toFixed(2)}'`);
    // Retrograde flag matters for planets only (the app never marks the node ℞).
    if (b.id <= 9 && Math.sign(p.longitudeSpeed) !== Math.sign(b.speed) && Math.abs(b.speed) > 1e-3) errs.push(`${b.name} retrograde mismatch`);
  }
  if (c.timeKnown) {
    const h = s.calculateHouses(jd, c.lat, c.lon, 'P');
    const ok = isFinite(h.ascendant) && h.cusps.slice(1, 13).every(isFinite);
    if (!ok) errs.push('Placidus not finite (reference had ' + c.system + ')');
    else {
      const da = am(h.ascendant, c.asc), dm = am(h.mc, c.mc); note('asc', da); note('mc', dm);
      if (da > TOL.angle) errs.push(`asc ${da.toFixed(2)}'`);
      if (dm > TOL.angle) errs.push(`mc ${dm.toFixed(2)}'`);
      h.cusps.slice(1, 13).forEach((x, i) => { const d = am(x, c.cusps[i]); note('cusps', d); if (d > TOL.cusp) errs.push(`cusp${i + 1} ${d.toFixed(2)}'`); });
    }
  }
  if (errs.length) fail++;
  console.log((errs.length ? 'FAIL ' : 'ok   ') + c.label.padEnd(20) + errs.join(', '));
}
console.log('\nworst error (arcmin):', Object.entries(worst).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · '));
console.log(fail ? `${fail} case(s) failed` : 'all cases pass');
process.exit(fail ? 1 : 0);
