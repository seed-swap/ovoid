import { add, mul, rotate, shape, spin, G } from "./dynamics.mjs";
/** Degrees to radians. */
const rad = Math.PI / 180;
/** Local meridian for a pole direction, with roll measured from increasing tilt. */
export function orient(b, tilt, heading, roll) {
  const a = tilt * rad,
    h = heading * rad;
  b.n = [Math.sin(a) * Math.cos(h), Math.sin(a) * Math.sin(h), Math.cos(a)];
  b.mark = rotate([Math.cos(a) * Math.cos(h), Math.cos(a) * Math.sin(h), -Math.sin(a)], b.n, roll * rad);
}
/** Start from point-mass solutions; let extended gravity perturb them freely. */
export function initial(mode) {
  return ["Ember", "Tide", "Iris"].map((name, i) => {
    const angle = (155 + 120 * i) * rad,
      r = 4.2,
      speed = Math.sqrt(G / (Math.sqrt(3) * r));
    const b = {
      name,
      m: 1,
      p: [r * Math.cos(angle), r * Math.sin(angle), 0],
      v: [-speed * Math.sin(angle), speed * Math.cos(angle), 0],
      s: shape(0.85, 1.36, 0.33),
    };
    // A compact inward launch demonstrates glancing impacts without requiring any setup.
    if (mode === 3) {
      b.v = add(mul(b.p, -0.08), mul(b.v, 0.5));
    }
    if (mode === 1) {
      const x = 6.6;
      b.p = mul([0.97000436, -0.24308753, 0], x * [1, -1, 0][i]);
      b.v = mul([0.466203685, 0.43236573, 0], Math.sqrt(G / x) * [1, 1, -2][i]);
      b.s = shape(0.59, 0.96, 0.32);
    }
    if (mode === 2) {
      // Circular Jacobi velocities about the binary and the overall barycenter.
      const v = Math.sqrt(G / 12),
        w = Math.sqrt((G * 2.08) / 14),
        side = [-1, 1, 0][i];
      b.p = [3 * side, (i === 2 ? 14 : 0) - (14 * 0.08) / 2.08, 0];
      b.v = [(i === 2 ? -w : 0) + (w * 0.08) / 2.08, side * v, 0];
      if (i === 2) {
        b.m = 0.08;
        b.s = shape(0.51, 0.81, 0.3);
      }
    }
    // Enforce threefold initial symmetry, not a trajectory constraint.
    if (mode === 0) {
      orient(b, 73, 125 + 120 * i, 47 * i);
      spin(b, add(mul(b.n, 0.92), [0, 0, 0.07]));
      return b;
    }
    orient(b, [65, 48, 80][i], [126, 336, 62][i], 0);
    spin(b, add(mul(b.n, [0.91, -0.76, 1.22][i]), [0.06, 0.08, 0.05]));
    return b;
  });
}
