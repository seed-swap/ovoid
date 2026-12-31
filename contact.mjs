import { add, sub, mul, dot, cross, norm, unit, omega } from "./rigid.mjs";

/** Extreme surface offset along a unit direction, using the same convex profile as the renderer. */
function support({ s, n }, dir) {
  const axial = dot(n, dir),
    lateral = sub(dir, mul(n, axial)),
    size = norm(lateral);
  if (size < 1e-10) return mul(n, Math.sign(axial) * s.H - s.center);
  if (!s.t && s.H === s.R) return mul(dir, s.R);
  // The derivative along the meridian changes sign once. Bisect without evaluating singular pole slopes.
  let lo = -1,
    hi = 1;
  for (let k = 0; k < 23; k++) {
    const u = (lo + hi) / 2;
    if (axial * s.H * Math.sqrt(1 - u * u) + size * s.R * (2 * s.t * u * u - u - s.t) > 0) lo = u;
    else hi = u;
  }
  const u = (lo + hi) / 2;
  return add(mul(n, s.H * u - s.center), mul(lateral, (s.R * Math.sqrt(1 - u * u) * (1 - s.t * u)) / size));
}
/** Maximize signed separation over supporting planes. The tangential witness gap is its gradient. */
function contact(a, b) {
  const d = sub(b.p, a.p),
    distance = norm(d);
  let n = distance ? mul(d, 1 / distance) : [1, 0, 0],
    rate = 1 / (a.s.bound + b.s.bound),
    best;
  for (let i = 0; i < 18; i++) {
    const ra = support(a, n),
      rb = support(b, mul(n, -1)),
      delta = sub(add(d, rb), ra),
      gap = dot(delta, n);
    if (!best || gap > best.gap) {
      const slope = sub(delta, mul(n, gap));
      best = { gap, n, ra, rb, slope };
      if (dot(slope, slope) < 1e-12) break;
      rate *= 1.25;
    } else rate *= 0.4;
    n = unit(add(best.n, mul(best.slope, rate)));
  }
  return best;
}
/** Apply a frictionless impulse at a shared point so the pair exchanges spin and orbital momentum. */
function resolve(a, b, { n, gap, ra, rb }, bounce) {
  const inv = 1 / a.m + 1 / b.m;
  // A slider can teleport shapes into each other. Separate by inverse mass without injecting velocity.
  if (gap < 0) {
    a.p = add(a.p, mul(n, gap / (inv * a.m)));
    b.p = sub(b.p, mul(n, gap / (inv * b.m)));
  }
  const point = mul(add(add(a.p, ra), add(b.p, rb)), 0.5);
  const armA = cross(sub(point, a.p), n),
    armB = cross(sub(point, b.p), n);
  const speed = dot(sub(b.v, a.v), n) + dot(omega(b), armB) - dot(omega(a), armA);
  if (speed >= 0) return;
  const angular = (body, arm) => dot(arm, omega({ ...body, L: arm }));
  const impulse = (-(1 + bounce) * speed) / (inv + angular(a, armA) + angular(b, armB));
  a.v = sub(a.v, mul(n, impulse / a.m));
  b.v = add(b.v, mul(n, impulse / b.m));
  a.L = sub(a.L, mul(armA, impulse));
  b.L = add(b.L, mul(armB, impulse));
}
/** Predict the next surface crossing from instantaneous point velocities; refine after each drift. */
export function collide(bodies, pairs, h, bounce, drift) {
  let left = h;
  // Cap event work even for a three-way pileup or a resting contact under strong gravity.
  for (let pass = 0; pass < 12; pass++) {
    let next = left,
      changed = false;
    for (const [i, j] of pairs) {
      const a = bodies[i],
        b = bodies[j],
        relative = sub(b.v, a.v);
      if (norm(sub(b.p, a.p)) > a.s.bound + b.s.bound + left * norm(relative)) continue;
      const hit = contact(a, b),
        { n, gap, ra, rb } = hit;
      const speed = dot(n, add(relative, sub(cross(omega(b), rb), cross(omega(a), ra))));
      if (gap <= 1e-7) {
        if (gap < -1e-8 || speed < -1e-8) {
          resolve(a, b, hit, bounce);
          changed = true;
        }
      } else if (speed < 0) next = Math.min(next, -gap / speed);
    }
    // Recheck remaining contacts after impulses invalidate their predicted arrival times.
    if (changed && pass < 5) continue;
    if (!left) return;
    drift(bodies, next);
    left -= next;
  }
  if (left > 0) drift(bodies, left);
}
