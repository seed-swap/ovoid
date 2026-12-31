import { test } from "node:test";
import assert from "node:assert/strict";
import { potential, shape, omega, spin, step, pair, G, sub, norm, rotate, totals, dot } from "./dynamics.mjs";
import { initial } from "./scenarios.mjs";
/** Compare scalar identities to absolute tolerance. */
function near(a, b, tol = 1e-12) {
  assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
}
test("spheres have analytic inertia, inverse square attraction and zero torque", () => {
  const [a, b] = initial(0);
  a.s = b.s = shape(2, 2, 0);
  near(a.s.axial, 1.6);
  near(a.s.transverse, 1.6);
  a.p = [0, 0, 0];
  b.p = [5, 0, 0];
  const { force, ta, tb } = pair(a, b, G);
  near(force[0], G / 25);
  near(norm(ta) + norm(tb), 0);
});
test("taper reversal mirrors odd moments and moves the mass center toward the fat end", () => {
  const a = shape(1, 2, 0.4),
    b = shape(1, 2, -0.4);
  assert.ok(a.center < 0 && Math.abs(a.oct) > 0.001);
  near(a.oct, -b.oct);
  near(a.q, b.q);
});
test("forces and both torques agree with spatial and angular energy differences", () => {
  const [a, b] = initial(1);
  b.s = shape(1.3, 1.6, -0.4);
  b.p = [-1, 2, 1];
  const { force, ta, tb } = pair(a, b, G),
    h = 1e-5;
  assert.ok(norm(ta) > 1e-4);
  const derivative = (f) => (f(-h) - f(h)) / (2 * h);
  for (let i = 0; i < 3; i++) {
    const axis = [0, 0, 0];
    axis[i] = 1;
    near(
      force[i],
      derivative((x) => pair({ ...a, p: a.p.map((p, j) => (i === j ? p + x : p)) }, b, G).energy),
      1e-9,
    );
    near(
      ta[i],
      derivative((x) => pair({ ...a, n: rotate(a.n, axis, x) }, b, G).energy),
      1e-9,
    );
    near(
      tb[i],
      derivative((x) => pair(a, { ...b, n: rotate(b.n, axis, x) }, G).energy),
      1e-9,
    );
  }
});
test("free wobble advances the pole and preserves spin energy and orthogonality", () => {
  const bodies = initial(0),
    b = bodies[0],
    w = [1, 2, 3],
    n = b.n;
  spin(b, w);
  near(norm(sub(omega(b), w)), 0);
  const energy = totals(bodies, 0).E;
  step(bodies, 0.1, 0);
  assert.ok(norm(sub(n, b.n)) > 0.01);
  near(totals(bodies, 0).E, energy);
  near(dot(b.n, b.mark), 0);
});
/** Isolate a moving pair from the third planet without gravity. */
function billiards() {
  const bodies = initial(0);
  bodies.forEach((b, i) => {
    b.s = shape(1, 1, 0);
    b.p = [[-3, 0, 50][i], 0, 0];
    b.v = [i === 0 ? 10 : 0, 0, 0];
    spin(b, [0, 0, 0]);
  });
  return bodies;
}
test("fast elastic spheres exchange velocities at first contact and finish the step", () => {
  const bodies = billiards(),
    [a, b] = bodies;
  step(bodies, 1, 0);
  near(a.v[0], 0);
  near(b.v[0], 10);
  near(a.p[0], -2);
  near(b.p[0], 9);
});
test("restitution controls rebound speed without changing total momentum", () => {
  const bodies = billiards(),
    [a, b] = bodies;
  step(bodies, 0.2, 0, 0.4);
  near(b.v[0] - a.v[0], 4);
  near(a.v[0] + b.v[0], 10);
});
test("glancing egg impact exchanges spin while conserving angular momentum and energy", () => {
  const bodies = billiards(),
    [a, b] = bodies;
  a.s = shape(0.7, 1.3, 0.33);
  a.p[1] = 0.4;
  const start = totals(bodies, 0);
  step(bodies, 0.3, 0);
  const end = totals(bodies, 0);
  assert.ok(norm(a.L) > 0.01);
  near(norm(sub(end.J, start.J)), 0, 1e-6);
  near(end.E, start.E, 1e-9);
});
test("enclosing spheres can overlap without a false side impact", () => {
  const bodies = billiards(),
    [a, b] = bodies;
  for (const body of [a, b]) {
    body.s = shape(0.4, 2, 0.25);
    body.n = [0, 0, 1];
    body.mark = [1, 0, 0];
  }
  step(bodies, 0.18, 0);
  near(a.v[0], 10);
  near(b.v[0], 0);
});
test("coincident centers separate without singular gravity", () => {
  const bodies = billiards(),
    [a, b] = bodies;
  a.p = b.p;
  assert.ok(Number.isFinite(totals(bodies, G).E));
  step(bodies, 0.005, G);
  assert.ok(norm(sub(a.p, b.p)) >= 1.99);
  assert.ok(Number.isFinite(totals(bodies, G).E));
});
for (let mode = 0; mode < 3; mode++)
  test(`preset ${mode} conserves energy and total angular momentum over 24 h`, () => {
    const bodies = initial(mode),
      start = totals(bodies, G);
    for (let i = 0; i < 4800; i++) assert.ok(step(bodies, 0.005, G));
    const { E, J } = totals(bodies, G);
    near(E / start.E, 1, 2e-5);
    near(norm(sub(J, start.J)), 0, 1e-10);
  });
test("well matches exterior gravity, stays finite at center and vanishes at zero G", () => {
  const [a, b] = initial(0);
  b.s = shape(0.1, 0.1, 0);
  near(potential(a, b.p[0], b.p[1], G), pair(a, b, G).energy / b.m);
  assert.ok(Number.isFinite(potential(a, ...a.p.slice(0, 2), G)));
  near(potential(a, 2, 3, 0), 0);
});
test("pinball keeps running after repeated impacts under gravity", () => {
  const bodies = initial(3),
    start = totals(bodies, G);
  let hits = 0;
  for (let k = 0; k < 4000; k++) {
    const before = bodies.map((b) => b.v);
    step(bodies, 0.002, G);
    if (bodies.some((b, i) => norm(sub(b.v, before[i])) > 0.4)) hits++;
  }
  assert.ok(hits >= 3);
  near(totals(bodies, G).E / start.E, 1, 0.03);
});
test("short-range force differentiates the regularized potential", () => {
  const [a, b] = initial(0);
  for (const r of [0.9, 2.4, 3.8]) {
    a.p = [0, 0, 0];
    b.p = [r, 0, 0];
    const h = 1e-6;
    const energy = (x) => pair(a, { ...b, p: [x, 0, 0] }, G).energy;
    near(pair(a, b, G).force[0], (energy(r + h) - energy(r - h)) / (2 * h), 1e-7);
  }
});
