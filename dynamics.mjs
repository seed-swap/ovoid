import { add, sub, mul, dot, cross, norm, unit, rotate, omega } from "./rigid.mjs";
export * from "./rigid.mjs";
import { collide } from "./contact.mjs";
/** Integrate homogeneous disks: radius R sqrt(1-u²)(1-tu), height H u. */
export function shape(R, H, t) {
  // Seven-point Gauss–Legendre integrates all polynomials here (degree ≤12) exactly.
  const nodes = [0, 0.4058451513773972, 0.7415311855993945, 0.9491079123427585];
  const weights = [0.4179591836734694, 0.3818300505051189, 0.2797053914892766, 0.1294849661688697];
  const disks = [];
  for (let i = -3; i <= 3; i++) {
    const u = Math.sign(i) * nodes[Math.abs(i)],
      r2 = R ** 2 * (1 - u * u) * (1 - t * u) ** 2;
    disks.push({ z: H * u, r2, w: r2 * weights[Math.abs(i)] });
  }
  const sum = (f) => disks.reduce((s, d) => s + d.w * f(d.z, d.r2), 0);
  const volume = sum(() => 1),
    center = sum((z) => z) / volume;
  // Use the mass center for both principal inertia and zonal gravity moments per mass.
  const avg = (f) => sum((z, r) => f(z - center, r)) / volume;
  const axial = avg((z, r) => r / 2),
    transverse = avg((z, r) => z * z + r / 4);
  const q = transverse - axial,
    oct = avg((z, r) => z ** 3 - 0.75 * z * r);
  const fourth = avg((z, r) => z ** 4 - 1.5 * z * z * r + (r * r) / 8);
  // Bound the entire egg by a stretched sphere, including the center offset.
  const bound = Math.max(H, R * (1 + Math.abs(t))) + Math.abs(center);
  return { R, H, t, center, axial, transverse, q, oct, fourth, bound };
}

/** Zonal potential terms divided by GM/r, angular derivative and radial order weight. */
function zonal(s, x, r) {
  const q = s.q / r ** 2,
    o = s.oct / r ** 3,
    h = s.fourth / r ** 4;
  const a = (q * (3 * x * x - 1)) / 2,
    b = (o * (5 * x ** 3 - 3 * x)) / 2,
    c = (h * (35 * x ** 4 - 30 * x * x + 3)) / 8;
  return {
    value: a + b + c,
    radial: 3 * a + 4 * b + 5 * c,
    dx: 3 * x * q + ((15 * x * x - 3) * o) / 2 + ((35 * x ** 3 - 15 * x) * h) / 2,
  };
}
/** XY potential per unit test mass. Only the plot uses the finite interior continuation. */
export function potential(b, x, y, g) {
  const dx = x - b.p[0],
    dy = y - b.p[1],
    dz = -b.p[2];
  const r = Math.sqrt(dx * dx + dy * dy + dz * dz),
    R = b.s.bound;
  const cosine = r ? (dx * b.n[0] + dy * b.n[1] + dz * b.n[2]) / r : 0;
  // Match the exterior at the bound, fading anisotropy into a uniform-sphere core.
  const f = Math.min(1, r / R),
    radius = Math.max(r, R);
  return ((-g * b.m) / radius) * ((3 - f * f) / 2 + f * f * zonal(b.s, cosine, radius).value);
}
/** Differentiate one mutual potential through combined degree four, including quadrupole coupling. */
export function pair(A, B, g) {
  const d = sub(B.p, A.p),
    distance = norm(d),
    e = distance ? mul(d, 1 / distance) : [1, 0, 0],
    bound = A.s.bound + B.s.bound,
    x = Math.min(1, distance / bound),
    // Smooth only inside the expansion limit. Keep the monopole Newtonian down to half the bound.
    r = x < 0.5 ? bound * (0.25 + x * x) : distance,
    k = (g * A.m * B.m) / r;
  const a = dot(A.n, e),
    b = dot(B.n, e),
    c = dot(A.n, B.n);
  const u = zonal(A.s, a, r),
    v = zonal(B.s, -b, r);
  const f = (A.s.q * B.s.q) / (4 * r ** 4);
  const qq = f * (105 * a * a * b * b - 15 * (a * a + b * b + 4 * a * b * c) + 3 + 6 * c * c);
  const da = u.dx + f * (210 * a * b * b - 30 * a - 60 * b * c);
  const db = -v.dx + f * (210 * b * a * a - 30 * b - 60 * a * c);
  const dc = f * (12 * c - 60 * a * b);
  // Differentiate the separation direction as well as its magnitude for noncentral forces.
  // Fade angular terms before they diverge. Differentiate both the taper and softened radius.
  const weight = x * x * (3 - 2 * x),
    excess = u.value + v.value + qq;
  const radial =
    ((1 + weight * (u.radial + v.radial + 5 * qq)) * Math.min(1, 2 * x)) / r -
    (6 * x * (1 - x) * excess) / bound;
  const tangent = sub(mul(e, a * da + b * db), add(mul(A.n, da), mul(B.n, db)));
  const force = add(mul(e, k * radial), mul(tangent, (k * weight) / (distance || 1)));
  const torque = (n, m, h) => mul(cross(n, add(mul(e, h), mul(m, dc))), k * weight);
  return {
    energy: -k * (1 + weight * excess),
    force,
    ta: torque(A.n, B.n, da),
    tb: torque(B.n, A.n, db),
  };
}
/** Unique mutual interactions. */
const pairs = [
  [0, 1],
  [0, 2],
  [1, 2],
];
/** Exchange equal and opposite impulses, including torques about each COM. */
function kick(bodies, h, g) {
  for (const [i, j] of pairs) {
    const A = bodies[i],
      B = bodies[j],
      { force, ta, tb } = pair(A, B, g);
    A.v = add(A.v, mul(force, h / A.m));
    B.v = sub(B.v, mul(force, h / B.m));
    A.L = add(A.L, mul(ta, h));
    B.L = add(B.L, mul(tb, h));
  }
}
/** Broad phase: skip surface calculations unless swept bounding spheres meet. */
export function close(bodies, h = 0) {
  return pairs.some(([i, j]) => {
    const a = bodies[i],
      b = bodies[j],
      d = sub(a.p, b.p),
      v = mul(sub(a.v, b.v), h);
    const t = Math.max(0, Math.min(1, -dot(d, v) / (dot(v, v) || 1)));
    return norm(add(d, mul(v, t))) <= a.s.bound + b.s.bound;
  });
}
/** Kick–drift–kick. Negative steps are only for pre-launch trails, never reverse dissipative hits. */
export function step(bodies, h, g, bounce = 1) {
  kick(bodies, h / 2, g);
  if (!close(bodies, h)) drift(bodies, h);
  else if (h < 0) return false;
  else collide(bodies, pairs, h, bounce, drift);
  kick(bodies, h / 2, g);
  return true;
}
/** Advance freely between impacts with exact torque-free symmetric top motion. */
function drift(bodies, h) {
  for (const b of bodies) {
    b.p = add(b.p, mul(b.v, h));
    const l = norm(b.L);
    if (!l) continue;
    // Precess the frame about fixed L, correcting the meridian around the body axis.
    const axis = unit(b.L),
      angle = (h * l) / (b.m * b.s.transverse);
    const phase = (h * dot(b.L, b.n) * (1 / b.s.axial - 1 / b.s.transverse)) / b.m;
    b.n = unit(rotate(b.n, axis, angle));
    const mark = rotate(rotate(b.mark, axis, angle), b.n, phase);
    b.mark = unit(sub(mark, mul(b.n, dot(mark, b.n))));
  }
}
/** Include rotation and orbital motion in both invariants. */
export function totals(bodies, g) {
  let E = 0,
    J = [0, 0, 0];
  for (const b of bodies) {
    E += (b.m * dot(b.v, b.v) + dot(b.L, omega(b))) / 2;
    J = add(J, add(b.L, mul(cross(b.p, b.v), b.m)));
  }
  for (const [i, j] of pairs) E += pair(bodies[i], bodies[j], g).energy;
  return { E, J };
}
