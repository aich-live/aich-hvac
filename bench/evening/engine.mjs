// The built engine with a second store beside the first, as a trial. No part of the library.
import { replace, trial } from '../heating/trial.mjs'

/** A zone with `second` = { area in m², capacity in J/K } has two stores side by side at its surface node. Each takes
 * the share of the opaque paths and of the radiant gains that belongs to its area. Partitions meet the first. The second
 * is quick, often quicker than an hour, for which the trapezoidal rule of the first swings past its aim. It approaches
 * the temperature of its hour along an exponential instead, with x its rate in 1/h. */
function second(model) {
  const steps = [
    ['function conductances(s, i) {', `function beside(s, op) {
    const { area, capacity } = s.z.second;
    const x = 9.1 * area * 3600 / capacity;
    const gone = 1 - Math.exp(-x);
    const m = s.two ??= { mass: s.z.initialMass, ms: 9.1 * area, fm: area / s.z.totalArea, hour: 3600 / capacity,
        storage: capacity / 3600 * gone / (1 - gone / x) };
    const all = s.ms + m.ms;
    if (op >= all)
        throw new RangeError('opaque UA >= mass conductance');
    const outer = op / (1 - op / all);
    s.em = outer * s.ms / all;
    m.em = outer * m.ms / all;
    m.md = m.storage + m.ms + m.em;
    s.beside = m.ms * (m.storage + m.em) / m.md;
}
function conductances(s, i) {`],
    [/if \(op >= s\.ms\)\s*throw new RangeError\([^)]*\);/, ''],
    ['s.em = op / (1 - op / s.ms);', 'beside(s, op);'],
    ['s.sd = s.inside + s.hw +', 's.sd = s.beside + s.inside + s.hw +'],
    ['s.fs = range(1 - s.fm -', 's.fs = range(1 - s.fm - s.two.fm -'],
    ['s.surfaceBase = (s.ms * s.massBase', `const m = s.two;
    m.base = (m.storage * m.mass + m.em * (w.dry + s.opaqueLift[i]) + m.fm * radiant) / m.md;
    s.surfaceBase = (m.ms * m.base + s.ms * s.massBase`],
    ['const operative =', `const m = s.two;
    const other = m.base + m.ms * surface / m.md;
    const operative =`],
    ['(s.fm + s.fs) * (half', '(s.fm + m.fm + s.fs) * (half'],
    ['s.em * (outside + s.opaqueLift[i] - mean);',
      's.em * (outside + s.opaqueLift[i] - mean) + m.em * (outside + s.opaqueLift[i] - other) - m.storage * (other - m.mass);'],
    ['s.mass = 2 * mean - s.mass;', 'm.mass += m.storage * m.hour * (other - m.mass);\n    s.mass = 2 * mean - s.mass;']
  ]
  return steps.reduce((text, [from, to]) => replace(text, from, to), model)
}

export const engine = name => trial(name, { second })
