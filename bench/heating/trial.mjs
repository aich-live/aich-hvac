// Copies of the built engine with one part of the circuit changed, to measure what a change of the model would bring.
// They are no part of the library.
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

function replace(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`the engine no longer has: ${from}`)
  return text.replace(from, to)
}

/** Convection inside that follows the temperature difference of the hour before: TARP, 1.31 |ΔT|^(1/3) on a vertical
 * face. h is the convective film, 6.6 the radiant one. The envelope keeps the film contained in its U. */
function films(model) {
  const circuit = `
function convection(s) {
    const surface = s.last ?? s.air;
    const apart = Math.abs(surface - s.air) * (s.film + 6.6) / 6.6;
    s.film = Math.min(6, Math.max(0.5, 1.31 * Math.cbrt(apart)));
    s.inside = s.film * (s.film + 6.6) / 6.6 * s.z.totalArea;
    s.ms = (s.film + 6.6) * s.z.massArea;
    const op = s.opaque.ua[s.hour];
    s.hw = s.glass.ua[s.hour];
    s.em = op / (1 - op / (9.1 * s.z.massArea));
    s.md = s.storage + s.ms + s.em + s.behind;
    s.sd = s.inside + s.hw + s.ms * (s.storage + s.em + s.behind) / s.md;
    s.fs = 1 - s.fm - s.hw / (9.1 * s.z.totalArea);
}
function prepare(s, sky, i) {
    s.hour = i;
    s.film ??= 2.5;
    convection(s);`
  const started = replace(model, 'function prepare(s, sky, i) {', circuit)
  return replace(started, 'const mean = s.behind > 0 ? s.mean', 's.last = surface;\n    const mean = s.behind > 0 ? s.mean')
    .replace(/if \(i === 0 \|\| s\.varies\)\s*conductances\(s, i\);/, '')
}

const trials = { 'trial films': films }
export const trialNames = Object.keys(trials)

export async function trial(name) {
  const root = new URL('../../', import.meta.url)
  const target = new URL(`node_modules/.trial/${name.replace(/ /g, '-')}/`, root)
  cpSync(new URL('dist/', root), target, { recursive: true })
  writeFileSync(new URL('package.json', target), '{"type":"module"}')
  const file = new URL('year/model.js', target)
  writeFileSync(file, trials[name](readFileSync(file, 'utf8')))
  return (await import(pathToFileURL(new URL('index.js', target).pathname))).year
}
