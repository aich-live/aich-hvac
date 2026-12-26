// Copies of the built engine with one part of the circuit changed, to measure what a change of the model would bring.
// They are no part of the library.
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function replace(text, from, to) {
  if (text.split(from).length !== 2 && !(from instanceof RegExp && from.test(text))) throw new Error(`the engine no longer has: ${from}`)
  return text.replace(from, to)
}

/** Convection inside that follows the temperature difference of the hour before: TARP, 1.31 |ΔT|^(1/3) on a vertical
 * face. h is the convective film, 6.6 the radiant one. The envelope keeps the film contained in its U. */
function films(model) {
  const circuit = `
function convection(s) {
    if (!s.held) {
        const surface = s.last ?? s.air;
        const apart = Math.abs(surface - s.air) * (s.film + 6.6) / 6.6;
        s.film = Math.min(6, Math.max(0.5, 1.31 * Math.cbrt(apart)));
    }
    s.inside = s.film * (s.film + 6.6) / 6.6 * s.z.totalArea;
    s.ms = (s.film + 6.6) * s.z.massArea;
    const op = s.opaque.ua[s.hour];
    s.hw = s.glass.ua[s.hour];
    s.em = op / (1 - op / (9.1 * s.z.massArea));
    s.md = s.storage + s.ms + s.em + s.behind + (s.deep ?? 0);
    s.sd = s.inside + s.hw + s.ms * (s.md - s.ms) / s.md;
    s.fs = 1 - s.fm - s.hw / (9.1 * s.z.totalArea);
}
function prepare(s, sky, i) {
    s.hour = i;
    s.film ??= 2.5;
    if (i > 0) convection(s);
    else`
  const started = replace(model, 'function prepare(s, sky, i) {', circuit)
  return replace(started, 'const mean = s.behind > 0 ? s.mean', 's.last = surface;\n    const mean = s.behind > 0 ? s.mean')
    .replace(/if \(i === 0 \|\| s\.varies\)(?=\s*conductances)/, '')
}

/** After `films`: the film follows the temperature difference of its own hour, by up to 40 damped rounds an hour. */
function within(model) {
  return replace(model, /^ {8}solve\(states\);$/m, `        solve(states);
        for (let round = 0; round < 40 && i > 0; round++) {
            let moved = 0;
            for (const s of states) {
                const before = s.film;
                s.last = s.behind > 0 ? surfaceOf(s, throughCores(s)) : s.surfaceBase + s.inside * s.air / s.sd;
                prepare(s, sky, i);
                s.film = (s.film + before) / 2;
                moved = Math.max(moved, Math.abs(s.film - before));
                s.held = true;
                prepare(s, sky, i);
                s.held = false;
            }
            solve(states);
            if (moved < 0.005) break;
        }`)
}

/** A second store behind the first, `z.deep` = { capacity in J/K, ua in W/K } between the two. Its mean over the hour
 * follows from that of the first, so it adds one conductance to the temperature at which it began the hour. */
function deep(model) {
  let next = replace(model, 's.md = s.storage + s.ms + s.em + s.behind;', `if (s.deep === undefined) {
        const store = 2 * s.z.deep.capacity / 3600;
        s.share = s.z.deep.ua / (store + s.z.deep.ua) || 0;
        s.deep = store * s.share;
        s.core = s.z.initialMass;
    }
    s.md = s.storage + s.ms + s.em + s.behind + s.deep;`)
  next = replace(next, '(s.storage + s.em + s.behind) / s.md', '(s.storage + s.em + s.behind + s.deep) / s.md')
  next = replace(next, 's.massBase = (s.storage * s.mass', 's.massBase = (s.deep * s.core + s.storage * s.mass')
  next = replace(next, 'const residual = envelopeGain', 'const residual = s.deep * (s.core - mean) + envelopeGain')
  return replace(next, 's.mass = 2 * mean - s.mass;',
    's.core = 2 * (s.core + s.share * (mean - s.core)) - s.core;\n    s.mass = 2 * mean - s.mass;')
}

const parts = { deep, films, within }

/** The engine with the changes that a name lists, such as "trial deep films". `more` adds changes to those above. */
export async function trial(name, more = {}) {
  const root = new URL('../../', import.meta.url)
  const target = new URL(`node_modules/.trial/${name.replace(/ /g, '-')}/`, root)
  cpSync(new URL('dist/', root), target, { recursive: true })
  writeFileSync(new URL('package.json', target), '{"type":"module"}')
  const file = new URL('year/model.js', target)
  const changed = name.split(' ').slice(1).reduce((text, part) => ({ ...parts, ...more })[part](text), readFileSync(file, 'utf8'))
  writeFileSync(file, changed)
  return (await import(pathToFileURL(new URL('index.js', target).pathname))).year
}
