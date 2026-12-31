import { readFile, writeFile } from "node:fs/promises";
// Inline the browser module graph so the downloadable file also works from file://.
const build = await Bun.build({ entrypoints: ["./app.mjs"], target: "browser", format: "iife" });
if (!build.success) throw new AggregateError(build.logs, "Browser build failed");
const script = await build.outputs[0].text();
const html = await readFile("index.html", "utf8");
const tag = '<script type="module" src="app.mjs"></script>';
if (!html.includes(tag)) throw Error("Missing app entry point");
// Keep attribution and the licence with the single file even when shared without the repository.
const readme = await readFile("README.md", "utf8");
const credits = readme.match(/## Credits[\s\S]*?(?=## Licence and feedback)/)?.[0];
const licence = await readFile("LICENSE.md", "utf8");
if (!credits || /-->/u.test(credits + licence)) throw Error("Missing or unsafe release notice");
const notice = `<!-- https://github.com/seed-swap/ovoid\n${credits}${licence}-->`;
await writeFile(
  "Ovoid.html",
  html.replace(tag, () => ` ${notice}\n<script>${script}</script>`),
);
