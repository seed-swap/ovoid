import { sub, mul, dot, cross, norm, shape, spin, omega, step, totals, G } from "./dynamics.mjs";
import { orient, initial } from "./scenarios.mjs";
import { ink, viewport } from "./view.mjs";
/** DOM controls for the single instrument. */
const $ = (id) => document.getElementById(id);
/** Convert UI degrees to solver radians. */
const rad = Math.PI / 180;
/** Reference state, independent of the evolving bodies. */
let launch,
  bodies,
  baseline,
  time,
  history,
  playing,
  selected = 0,
  g = G,
  dt = 0.005,
  bounce = 1,
  credit = 0;
/** Display changes do not perturb physical state. */
const options = {
  wells: true,
  grid: false,
  trails: true,
  axes: false,
  labels: true,
  follow: false,
  span: 13,
};
/** Keep trajectory samples in the inertial frame. Positions are replaced, never mutated. */
function sample(state) {
  return state.map((b) => b.p);
}
/** Provide genuine past arcs even at t=0 by integrating a copy backward. */
function past() {
  const back = structuredClone(bodies),
    trail = [];
  for (let i = 0; i < 320; i++) {
    if (!step(back, -0.0125, g) || !step(back, -0.0125, g)) break;
    trail.push(sample(back));
  }
  return trail.reverse();
}
/** Toggle transport without accumulating wall time while stopped. */
function play(on) {
  playing = on;
  credit = 0;
  $("run").textContent = on ? "Ⅱ  Pause" : "▶  Play";
  if (!on) refresh();
}
/** Rebase diagnostics after a deliberate physical intervention. */
function rebase() {
  launch = structuredClone(bodies);

  baseline = totals(bodies, g);
}
/** Rewind to the user's most recent initial conditions. */
function restart() {
  bodies = structuredClone(launch);
  time = 0;
  rebase();
  history = past();
  play(true);
  refresh();
}
/** Select a planet without changing its state. */
function select(i) {
  selected = i;
  document.querySelector("aside").style.setProperty("--tint", ink[i]);
  document.querySelectorAll("nav button").forEach((el, j) => el.classList.toggle("active", i === j));
  refresh();
}
/** Shared camera for interactive and paused frames. */
const camera = viewport($("sky"), select);
/** Load a complete physical scenario, including solver defaults. */
function preset() {
  const mode = $("preset").selectedIndex;
  options.span = [13, 17, 32, 14][mode];
  camera.reset();
  g = G;
  dt = mode === 3 ? 0.002 : 0.005;
  bounce = 1;
  launch = initial(mode);
  restart();
  select(0);
}

/** Each field binds a numeric editor and scrubber to a live-state getter. */
const fields = [];
/** Physical edits preserve unspecified instantaneous velocities, not the old momenta. */
function field(parent, name, min, max, increment, get, set) {
  const label = document.createElement("div");
  label.className = "param";
  label.textContent = name;
  const slider = document.createElement("input"),
    number = document.createElement("input");
  slider.type = "range";
  number.type = "number";
  for (const el of [slider, number]) {
    el.name = name + "-" + el.type;
    el.min = min;
    el.max = max;
    el.step = el === slider ? increment : "any";
    el.setAttribute("aria-label", name);
    label.append(el);
  }
  parent.append(label);
  const update = () => {
    const value = get(bodies[selected]);
    if (!slider.matches(":active")) slider.value = value;
    if (document.activeElement !== number) number.value = +value.toFixed(Math.abs(value) >= 10 ? 3 : 5);
  };
  fields.push(update);
  const edit = (value) => {
    if (!Number.isFinite(value) || value < min || value > max) return;
    // Preserve playback, clock and real trajectory through live edits. Break teleport segments only.
    const body = bodies[selected];
    const position = body.p;
    set(body, value);
    if (position !== body.p) history.push(sample(bodies).map((p, i) => (i === selected ? null : p)));
    if (history.length > 320) history.shift();
    rebase();
    refresh();
  };
  slider.oninput = () => edit(slider.valueAsNumber);
  number.onchange = () => edit(number.valueAsNumber);
  number.onblur = update;
  number.onkeydown = (e) => {
    if (e.key === "Enter") number.blur();
  };
}
/** Sync visible readings without replacing any focused controls. */
function refresh() {
  for (const update of fields) update();
}
/** Group controls so a tablet can dedicate its lower pane to one experiment. */
function group(title, help, open = false) {
  const el = document.createElement("details");
  el.open = open;
  el.innerHTML = `<summary>${title}</summary><p>${help}</p>`;
  $("controls").append(el);
  return el;
}
/** Reconstruct Euler angles from the current frame for editing, never for integration. */
function angles(b) {
  const tilt = Math.acos(Math.min(1, Math.max(-1, b.n[2]))) / rad,
    heading = Math.atan2(b.n[1], b.n[0]) / rad;
  const base = {};
  orient(base, tilt, heading, 0);
  return [tilt, heading, Math.atan2(dot(b.mark, cross(b.n, base.mark)), dot(b.mark, base.mark)) / rad];
}
/** Build all body and solver controls once. */
function panel() {
  initial(0).forEach(({ name }, i) => {
    const button = document.createElement("button");
    button.textContent = "● " + name;
    button.style.setProperty("--planet", ink[i]);
    button.onclick = () => select(i);
    document.querySelector("nav").append(button);
  });
  const form = group("Mass & shape", "Earth masses and radii · taper toward + pole", true);
  field(
    form,
    "Mass",
    0.01,
    20,
    0.01,
    (b) => b.m,
    (b, x) => {
      const w = omega(b);
      b.m = x;
      spin(b, w);
    },
  );
  [
    ["Radius R", "R", 0.1, 4],
    ["Half-height H", "H", 0.1, 5],
    ["Taper t", "t", -0.45, 0.45],
  ].forEach(([name, key, min, max]) => {
    field(
      form,
      name,
      min,
      max,
      0.01,
      (b) => b.s[key],
      (b, x) => {
        const w = omega(b),
          s = { ...b.s, [key]: x };
        b.s = shape(s.R, s.H, s.t);
        spin(b, w);
      },
    );
  });
  field(
    $("impact"),
    "Bounce",
    0,
    1,
    0.01,
    () => bounce,
    (_, x) => (bounce = x),
  );
  const pose = group("Orientation", "Pole direction and roll · degrees", true);
  ["Tilt", "Heading", "Roll"].forEach((name, i) =>
    field(
      pose,
      name,
      i ? -180 : 0,
      180,
      1,
      (b) => angles(b)[i],
      (b, x) => {
        const w = omega(b),
          values = angles(b);
        values[i] = x;
        orient(b, ...values);
        spin(b, w);
      },
    ),
  );
  for (const [title, units, key, limit] of [
    ["Spin", "° / h", "w", 720],
    ["Position", "R⊕", "p", 50],
    ["Velocity", "R⊕ / h", "v", 15],
  ]) {
    const container = group(title, `World axes · ${units}`, key === "w");
    const read = (b) => (key === "w" ? mul(omega(b), 1 / rad) : b[key]);
    ["X", "Y", "Z"].forEach((axis, i) =>
      field(
        container,
        title + " " + axis,
        -limit,
        limit,
        key === "w" ? 1 : 0.01,
        (b) => read(b)[i],
        (b, x) => {
          const vector = read(b).slice();
          vector[i] = x;
          if (key === "w") spin(b, mul(vector, rad));
          else b[key] = vector;
        },
      ),
    );
  }
  for (const key of ["grid", "trails", "axes", "labels", "follow"]) {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.type = "checkbox";
    input.name = key;
    input.checked = options[key];
    input.onchange = () => (options[key] = input.checked);
    label.append(input, key[0].toUpperCase() + key.slice(1));
    $("view").append(label);
  }
  field(
    $("solver"),
    "Gravity ×",
    0,
    5,
    0.01,
    () => g / G,
    (_, x) => (g = G * x),
  );
  field(
    $("solver"),
    "Step (s)",
    0.1,
    60,
    0.1,
    () => dt * 3600,
    (_, x) => (dt = x / 3600),
  );
}
/** Stable star positions, redrawn only on resize. */
function stars() {
  const canvas = $("stars"),
    ctx = canvas.getContext("2d");
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  let seed = 8123;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (canvas.width * canvas.height) / 520; i++) {
    ctx.fillStyle = `rgba(210,225,255,${0.12 + rand() ** 3 * 0.68})`;
    const r = 0.5 + rand() ** 4 * 1.35;
    ctx.fillRect(rand() * canvas.width, rand() * canvas.height, r, r);
  }
}
/** Sample trails at roughly uniform simulated intervals, including impacts. */
function advance() {
  step(bodies, dt, g, bounce);
  const before = time;
  time += dt;
  if (Math.floor(time * 40) > Math.floor(before * 40)) {
    history.push(sample(bodies));
    if (history.length > 320) history.shift();
  }
}
/** Pace fixed steps independently of screen refresh, capping catch-up after backgrounding. */
let last = performance.now(),
  reading = 0;
/** Refresh diagnostics more slowly than the animation. */
function frame(now) {
  // Cap the CPU ray caster at about 30 fps even on high-refresh screens.
  if (now - last < 31) {
    requestAnimationFrame(frame);
    return;
  }
  if (playing) {
    credit = Math.min(credit + Math.min(0.1, (now - last) / 1000) * parseFloat($("speed").value), 500 * dt);
    // Give physics a soft 5 ms budget; shed overdue playback rather than chase a contact backlog.
    const deadline = performance.now() + 5;
    while (credit >= dt) {
      credit -= dt;
      advance();
      if (performance.now() >= deadline) {
        credit = 0;
        break;
      }
    }
  }
  last = now;
  camera.draw(bodies, history, selected, options, g);
  if (now - reading > 120) {
    reading = now;
    if (playing) refresh();
    $("time").textContent = `${time.toFixed(3)} h`;
    const { E, J } = totals(bodies, g);
    const ratio = (delta, base) => (base ? Math.abs(delta / base).toExponential(1) : "—");
    $("drift").textContent =
      `ΔE ${ratio(E - baseline.E, baseline.E)} · ΔJ ${ratio(norm(sub(J, baseline.J)), norm(baseline.J))}`;
  }
  requestAnimationFrame(frame);
}
// Wire transport only after the editors exist so every action can resync them.
panel();
preset();
new ResizeObserver(stars).observe($("sky"));
$("run").onclick = () => play(!playing);
$("step").onclick = () => {
  play(false);
  advance();
  refresh();
};
$("restart").onclick = restart;
$("preset").onchange = preset;
$("restore").onclick = preset;
$("wells").onclick = () => {
  options.wells = !options.wells;
  $("wells").setAttribute("aria-pressed", String(options.wells));
};
$("home").onclick = camera.reset;
$("minus").onclick = () => camera.magnify(0.8);
$("plus").onclick = () => camera.magnify(1.25);
$("info").onclick = () => {
  play(false);
  document.querySelector("dialog").showModal();
};
requestAnimationFrame(frame);
