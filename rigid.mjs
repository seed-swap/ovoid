/** Cartesian vectors in Earth radii, Earth masses and hours. */
export const add = (a, b) => a.map((x, i) => x + b[i]),
  mul = (a, k) => a.map((x) => x * k),
  sub = (a, b) => add(a, mul(b, -1));
/** Euclidean inner and exterior products. */
export const dot = ([x, y, z], [u, v, w]) => x * u + y * v + z * w,
  cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
/** Vector length and normalization for nonzero directions. */
export const norm = (a) => Math.sqrt(dot(a, a)),
  unit = (a) => mul(a, 1 / norm(a));
/** Earth standard gravitational parameter converted from km³/s². */
export const G = (398600.4418 * 3600 ** 2) / 6371 ** 3;
/** Rotate a vector about a unit axis. */
export function rotate(v, n, t) {
  return add(add(mul(v, Math.cos(t)), mul(cross(n, v), Math.sin(t))), mul(n, dot(v, n) * (1 - Math.cos(t))));
}

/** Inertial angular velocity from spin momentum and symmetry direction. */
export function omega({ s, m, L, n }) {
  return add(mul(L, 1 / (m * s.transverse)), mul(n, (dot(L, n) * (1 / s.axial - 1 / s.transverse)) / m));
}
/** Set spin while keeping orientation fixed. */
export function spin(b, w) {
  b.L = mul(add(mul(w, b.s.transverse), mul(b.n, dot(w, b.n) * (b.s.axial - b.s.transverse))), b.m);
}
