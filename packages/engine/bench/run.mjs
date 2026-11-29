// Bundles bench.ts with esbuild and runs it on plain node. `tsx` adds keepNames overhead that distorts profiles.
import { build } from "esbuild";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(mkdtempSync(join(tmpdir(), "sysbox-bench-")), "bench.mjs");
await build({ entryPoints: [join(here, "bench.ts")], bundle: true, platform: "node", format: "esm", outfile: out });
process.exit(spawnSync(process.execPath, [out], { stdio: "inherit" }).status ?? 1);
