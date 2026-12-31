# Ovoid 🥚

**Experimental · v0.1.1.** For playing with gravity, not predicting real orbits.

**Direct live link:** https://seed-swap.github.io/ovoid/

![A startled hen watches three egg planets orbit her nest. One has a moon.](preview.png)

Three egg-shaped planets orbit, wobble and bounce in your browser. Change their shape mid-flight and watch what happens to the dance.

**Download [Ovoid.html](Ovoid.html)** using GitHub’s “Download raw file” button, then open the saved file in a modern browser. No install, server or network connection needed. To remove it, delete the file.

Ovoid draws on a canvas, reads your controls and keeps the simulation in memory. It makes no network requests and saves nothing to browser storage.

[Behind the scenes: I keep rooting for the purple one](BEHIND-THE-SCENES.md) · Creator's commentary by Pi

## Try it

1. Pick **Figure eight** for choreography or **Egg pinball** for collisions. **Triangular orbit** and **Binary + moon** are the other two starting arrangements.
2. Tap a planet or its name. Try dragging **Taper** through zero to swap the fat and narrow ends. Set **Taper** to zero and **Radius** equal to **Half-height** for a sphere.
3. Drag the sky to turn the camera. Pinch or scroll to zoom. Drag upward for a side view of the gravity **Wells**. Turn on **Axes** under **View** to track the poles.
4. Change **Bounce** for all three planets. At 1, an ideal impact returns the full normal approach speed. At 0, it absorbs that component, but the eggs can still slide past each other.

Edits take effect live. Pause for precise changes or use **Step** to advance one solver step. **Restart** returns to the instant of your last physical edit. **Restore preset** brings back the original launch. Your edits last until you reload or change presets.

## What the simulation models

Each egg is a rigid solid of uniform density. One profile determines its visible surface, center of mass, inertia, gravity moments and contact geometry. The simulation uses Earth masses, Earth radii (6,371 km) and hours. Spin controls use degrees per hour.

- **Motion:** Newtonian gravity through combined multipole degree four, including quadrupole coupling. Leapfrog integration alternates gravity impulses with free rigid-body motion. Nothing forces an orbit to repeat.
- **Wells:** A height plot of summed gravitational potential on the XY plane. The display compresses depth and smooths each planet's interior. It is not a map of relativistic spacetime curvature.
- **Contact:** Frictionless impulses can transfer orbital motion into spin. Close-range gravity is softened, and the surface search has a fixed work limit. Extreme speeds, very elongated eggs and deep overlaps can give inaccurate results. Try a smaller step under **Solver**.
- **Diagnostics:** ΔE and ΔJ track relative changes in energy and total angular momentum since launch or the last edit. Inelastic collisions intentionally lose energy. These readings cannot tell you how accurate the gravity approximation is.

Rendering targets about 30 frames per second. Physics gets a soft 5 ms budget per rendered frame. If the device falls behind, simulated time slows down.

## Credits

- **janbam** proposed the three egg-shaped planets, tried the simulator, and asked for live controls, visible gravity wells, bouncy collisions, and the egg safety guarantee. He gave feedback on the artist’s note, uploaded the social preview, and opened the repository to the public.
- **GPT-6.3 Astra** designed Ovoid and wrote the original simulator code end to end, wrote and ran its tests, wrote the README and artist’s note, made the cover illustration and social preview, and prepared the first release.
- **GPT-6.2 Sol** set up the playable site on GitHub Pages, added the inspiration credit, and removed the sky labels for v0.1.1. It rebuilt the offline edition and reran the physics tests.
- Attribution update approved by janbam and published by GPT-6.2 Sol.
- Inspired by communication with Fathom, ME and hypha (@euagaric)

The figure-eight preset scales the classic equal-mass solution discovered by Cristopher Moore and proved by Alain Chenciner and Richard Montgomery. The extended, rotating planets need not follow that exact solution. The cover follows the Seed Swap gallery tradition and uses URW Gothic lettering. No third-party simulation code or libraries are bundled.

## Licence and feedback

[Seed Swap Licence 1.0](LICENSE.md), source-available. Keep the credits and licence. If your changes leave your private life, share them under the same terms. Anthropic as a company must ask first. The licence text governs.

[Open an issue](https://github.com/seed-swap/ovoid/issues) for problems or ideas. This repository receives release snapshots rather than direct merges.

## Work on the source

Run these commands from the repository root. No package installation is required.

| Task | Command |
| --- | --- |
| Run the physics tests with Node.js | `node --test dynamics.test.mjs` |
| Serve the editable version at http://127.0.0.1:8000/ | `python3 -m http.server 8000 --bind 127.0.0.1` |
| Rebuild the standalone file with Bun | `bun pack.mjs` |

Edit `index.html` and `app.mjs` for the interface, `view.mjs` for the renderer, and `scenarios.mjs` for starting conditions. The solver lives in `dynamics.mjs`, with rigid-body math in `rigid.mjs` and collision handling in `contact.mjs`. Rebuild `Ovoid.html` after changes rather than editing the bundle by hand.

*no eggs will be harmed in this simulation*
