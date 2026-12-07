// Runs the browser checks for every milestone against one URL.
// Usage: node e2e/run.mjs [baseURL]   (default: http://localhost:4173/, i.e. `npm run preview`)
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const base = process.argv[2] ?? "http://localhost:4173/";
const dir = fileURLToPath(new URL(".", import.meta.url));
let failed = 0;

for (const m of ["m1", "m2", "m3"]) {
  console.log(`\n== ${m.toUpperCase()} against ${base}`);
  const r = spawnSync(process.execPath, [`${dir}${m}.mjs`, base], { stdio: "inherit" });
  if (r.status !== 0) failed++;
}

console.log(failed ? `\n${failed} milestone(s) had failures.` : "\nAll milestones passed.");
process.exitCode = failed ? 1 : 0;
