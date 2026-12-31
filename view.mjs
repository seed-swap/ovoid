import { add, sub, mul, cross, dot, potential, G } from "./dynamics.mjs";
/** Pigments from shadow to highlight, with matching plot ink. */
export const ink = ["#ffb378", "#80e6dc", "#c7aeff"];
/** Scratch bitmap reused for the visible part of each surface. */
const tile = document.createElement("canvas"),
  paint = tile.getContext("2d");
/** Orthographic ray casting against the same analytic profile used by the mass model. */
function surface(ctx, body, index, cx, cy, scale, project) {
  const {
    s: { R, H, t, center, bound },
    n,
    mark,
  } = body;
  const [a, b, c] = project(n),
    [mx, my, mz] = project(mark),
    [vx, vy, vz] = project(cross(n, mark));
  // Clip before sampling and bound pixel cost at high zoom.
  const left = Math.max(0, Math.floor(cx - scale * bound)),
    top = Math.max(0, Math.floor(cy - scale * bound));
  const width = Math.min(ctx.canvas.width, cx + scale * bound) - left,
    height = Math.min(ctx.canvas.height, cy + scale * bound) - top;
  if (width <= 0 || height <= 0) return;
  const stride = Math.max(1, Math.max(width, height) / 420);
  const w = (tile.width = Math.ceil(width / stride)),
    h = (tile.height = Math.ceil(height / stride));
  const pixels = paint.createImageData(w, h),
    data = pixels.data;
  const [red, green, blue] = ink[index]
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16));
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = (left + (i + 0.5) * stride - cx) / scale,
        y = (top + (j + 0.5) * stride - cy) / scale;
      const q = x * a + y * b,
        rr = x * x + y * y;
      // Minimize radial distance minus concave profile on the axial slab, then find the near root.
      let lo = -bound,
        hi = bound;
      if (Math.abs(c) > 1e-10) {
        const mid = (-center - q) / c,
          span = H / Math.abs(c);
        lo = Math.max(lo, mid - span);
        hi = Math.min(hi, mid + span);
      } else if (Math.abs(q + center) > H) continue;
      if (lo >= hi) continue;
      const front = hi;
      for (let k = 0; k < 11; k++) {
        const z = (lo + hi) / 2,
          p = q + c * z,
          u = (p + center) / H;
        const radius = Math.sqrt(Math.max(1e-18, rr + z * z - p * p));
        const slope = (R * (2 * t * u * u - u - t)) / (H * Math.sqrt(Math.max(1e-18, 1 - u * u)));
        if (z - c * p > radius * slope * c) hi = z;
        else lo = z;
      }
      let z = (lo + hi) / 2,
        p = q + c * z,
        u = (p + center) / H;
      if (rr + z * z - p * p > R * R * (1 - u * u) * (1 - t * u) ** 2) continue;
      lo = z;
      hi = front;
      for (let k = 0; k < 15; k++) {
        z = (lo + hi) / 2;
        p = q + c * z;
        u = (p + center) / H;
        if (rr + z * z - p * p > R * R * (1 - u * u) * (1 - t * u) ** 2) hi = z;
        else lo = z;
      }
      // Surface normal from the implicit gradient; marble follows the rotating body frame.
      const offset = p + (R * R * (1 - t * u) * (2 * t * u * u - u - t)) / H;
      const nx = x - offset * a,
        ny = y - offset * b,
        nz = z - offset * c,
        len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const light = Math.max(0, (-0.58 * nx - 0.64 * ny + 0.5 * nz) / len);
      const rim = Math.pow(1 - Math.max(0, nz / len), 3);
      const X = (x * mx + y * my + z * mz) / R,
        Y = (x * vx + y * vy + z * vz) / R;
      const curl = Math.sin(5 * X + 3 * Y + 7 * u) + 0.5 * Math.sin(10 * Y - 6 * X + 13 * u);
      const band = u * 21 + curl * 1.6 + 0.23 * Math.sin(32 * u + 7 * X + curl * 3);
      const vein = Math.sin(band) + 0.36 * Math.sin(3 * band) + 0.17 * Math.sin(9 * band + X * 6);
      const tone = (0.13 + 0.84 * Math.sqrt(light)) * (0.85 + 0.17 * vein) + rim * 0.45;
      const gleam = light ** 5 * 48 + rim * 28;
      const k = 4 * (j * w + i);
      data[k] = red * tone + gleam;
      data[k + 1] = green * tone + gleam + 2;
      data[k + 2] = blue * tone + gleam + 10;
      data[k + 3] = 255;
    }
  paint.putImageData(pixels, 0, 0);
  ctx.drawImage(tile, left, top, w * stride, h * stride);
}

/** Deform a world-anchored lattice by the summed potential; batch segments by tint and depth. */
function wells(ctx, bodies, g, center, screen, span) {
  const spacing = 2 ** Math.round(Math.log2(span / 28));
  const x0 = Math.round(center[0] / spacing),
    y0 = Math.round(center[1] / spacing);
  const paths = Array.from({ length: 4 * 16 }, () => new Path2D());
  const previous = [];
  for (let j = -31; j <= 31; j++) {
    let left;
    for (let i = -31; i <= 31; i++) {
      const x = (x0 + i) * spacing,
        y = (y0 + j) * spacing;
      let total = 0,
        strongest = 0,
        tint = 3;
      for (let k = 0; k < 3; k++) {
        const strength = -potential(bodies[k], x, y, g) / G;
        total += strength;
        if (strength > strongest) {
          strongest = strength;
          tint = k;
        }
      }
      // Compress deep wells, keeping zero gravity flat and weak distant lines neutral.
      const depth = Math.tanh(total / 1.6);
      const point = screen([x, y, -4.6 * depth]);
      const fade = Math.min(1, (31 - Math.max(Math.abs(i), Math.abs(j))) / 7);
      const level = Math.floor((2 + 13 * depth) * fade);
      const path = paths[16 * (strongest > 0.24 ? tint : 3) + level];
      if (left) {
        path.moveTo(...left);
        path.lineTo(...point);
      }
      if (previous[i + 31]) {
        path.moveTo(...previous[i + 31]);
        path.lineTo(...point);
      }
      previous[i + 31] = left = point;
    }
  }
  ctx.save();
  ctx.lineWidth = 0.85;
  paths.forEach((path, k) => {
    ctx.strokeStyle = ink[Math.floor(k / 16)] ?? "#91aad1";
    ctx.globalAlpha = (k % 16) / 21;
    ctx.stroke(path);
  });
  ctx.restore();
}
/** Camera and plot share a single orthonormal basis; drag rotates, wheel or pinch zooms. */
export function viewport(canvas, select) {
  const ctx = canvas.getContext("2d"),
    touches = new Map();
  let yaw,
    elevation,
    zoom,
    targets = [],
    origin,
    previous;
  const reset = () => {
    yaw = 0;
    elevation = 0.82;
    zoom = 1;
  };
  reset();
  const magnify = (f) => (zoom = Math.min(10, Math.max(0.03, zoom * f)));
  canvas.onwheel = (e) => {
    e.preventDefault();
    magnify(Math.exp(-e.deltaY * 0.001));
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, e);
    origin = touches.size === 1 ? e : null;
  };
  canvas.onpointermove = (e) => {
    const old = touches.get(e.pointerId);
    if (!old) return;
    const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (origin && distance(origin, e) > 5) origin = null;
    touches.set(e.pointerId, e);
    if (touches.size === 1) {
      yaw -= (e.clientX - old.clientX) * 0.008;
      elevation += (e.clientY - old.clientY) * 0.008;
    } else {
      const other = [...touches.values()].find((p) => p !== e);
      magnify((distance(other, e) + 1) / (distance(other, old) + 1));
    }
  };
  canvas.onpointerup = (e) => {
    touches.delete(e.pointerId);
    const hit = targets.findLast((p) => Math.hypot(p.x - e.offsetX, p.y - e.offsetY) < p.r);
    if (origin && hit) select(hit.i);
    origin = null;
  };
  canvas.onpointercancel = (e) => {
    touches.delete(e.pointerId);
    origin = null;
  };
  /** Paint the reference plane, historical trajectories and depth-sorted bodies. */
  function draw(bodies, history, selected, options, g) {
    const W = canvas.clientWidth,
      H = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
    }
    // Paused frames need no ray casting unless the camera, bodies or display changed.
    const signature = JSON.stringify([
      W,
      H,
      d,
      yaw,
      elevation,
      zoom,
      selected,
      options,
      g,
      bodies,
      history.length,
    ]);
    if (previous === signature) return;
    previous = signature;
    const scale = (Math.min(W, H) / options.span) * zoom;
    const right = [Math.cos(yaw), Math.sin(yaw), 0],
      front = [right[1] * Math.cos(elevation), -right[0] * Math.cos(elevation), Math.sin(elevation)];
    const down = cross(right, front),
      project = (p) => [dot(p, right), dot(p, down), dot(p, front)];
    const center = options.follow ? bodies[selected].p : [0, 0, 0];
    const screen = (p) => add(mul(project(sub(p, center)), scale), [W / 2, H / 2, 0]);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const line = (p, q, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(...p);
      ctx.lineTo(...q);
      ctx.stroke();
    };
    if (options.wells) wells(ctx, bodies, g, center, screen, options.span / zoom);
    if (options.grid) {
      const [x, y] = screen([0, 0, 0]);
      ctx.strokeStyle = "#acc2ea20";
      for (let i = 2; i <= 20; i += 2) {
        ctx.beginPath();
        ctx.ellipse(x, y, i * scale, i * scale * Math.abs(front[2]), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 12; i++)
        line(
          [x, y],
          screen([20 * Math.cos((i * Math.PI) / 6), 20 * Math.sin((i * Math.PI) / 6), 0]),
          "#acc2ea15",
        );
    }
    // Fade only sampled history, never imply a predicted closed orbit.
    if (options.trails)
      bodies.forEach((body, i) => {
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        let prev;
        for (const [k, sample] of history.entries()) {
          if (!sample[i]) {
            prev = null;
            continue;
          }
          const p = screen(sample[i]);
          ctx.globalAlpha = (k / history.length) ** 1.5 * 0.85;
          if (prev) line(prev, p, ink[i]);
          prev = p;
        }
        if (prev) line(prev, screen(body.p), ink[i]);
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
      });
    targets = bodies
      .map((body, i) => {
        const [x, y, z] = screen(body.p);
        return { x, y, z, i, r: body.s.bound * scale };
      })
      .sort((a, b) => a.z - b.z);
    for (const { x, y, i, r } of targets) {
      const body = bodies[i],
        color = ink[i];
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 1.55 * r);
      glow.addColorStop(0, color + "30");
      glow.addColorStop(1, color + "00");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 2 * r, y - 2 * r, 4 * r, 4 * r);
      ctx.save();
      ctx.resetTransform();
      surface(ctx, body, i, x * d, y * d, scale * d, project);
      ctx.restore();
      if (options.axes) {
        const axis = mul(project(body.n), r * 1.22);
        line(sub([x, y, 0], axis), add([x, y, 0], axis), color);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + axis[0], y + axis[1], 3, 0, 7);
        ctx.fill();
      }
      if (options.labels) {
        ctx.fillStyle = color;
        ctx.font = "12px monospace";
        ctx.textAlign = "center";
        ctx.fillText((i === selected ? "◆  " : "") + body.name.toUpperCase(), x, y + r + 12);
      }
    }
    const bar = 2 ** Math.floor(Math.log2(85 / scale));
    ctx.fillStyle = "#a7afc2";
    ctx.textAlign = "left";
    ctx.font = "11px monospace";
    ctx.fillText(bar + " R⊕", 18, H - 26);
    line([18, H - 18], [18 + bar * scale, H - 18], "#a7afc2");
  }
  return { draw, reset, magnify };
}
