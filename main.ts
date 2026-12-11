// Token Launch Radar — hand-in program (Node 22, standard library only).
// Reads the sealed snapshot, ranks every protocol that records no token by implied
// launch value, writes board.json, the dashboard + its compact data, screenshots,
// and dossier.json via make.fun's vendored board library.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { buildBoard, type Snapshot } from "./lib/model.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const snapPath = process.env.SNAPSHOT_PATH ?? "/input/snapshot.json";
const snap = JSON.parse(readFileSync(snapPath, "utf8")) as Snapshot;
const { rows, multiples } = buildBoard(snap);

mkdirSync(join(out, "dashboard"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
cpSync(join(here, "dashboard"), join(out, "dashboard"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

writeFileSync(join(out, "board.json"), JSON.stringify({
  as_of: snap.as_of, floor_usd: snap.floor_usd,
  model: "implied = TVL x category peer mcap/TVL median (shrunk to global) x damped 7d momentum x log-age maturity x chain breadth",
  rows,
}, null, 1));

// Compact dashboard data: arrays, not objects, so the dossier shows the whole source.
const compact = rows.map((r) => [r.rank, r.slug, r.name, r.category, r.chains.join("/"),
  r.tvl_usd, r.change_7d, r.age_days, r.implied_value_usd, r.peer_multiple, r.tier]);
const peers = Object.entries(multiples.table)
  .map(([cat, v]) => [cat, Number(v.multiple.toFixed(3)), v.peers])
  .sort((a, b) => Number(b[1]) - Number(a[1]));
writeFileSync(join(out, "dashboard", "data.js"),
  `window.RADAR=${JSON.stringify({ asOf: snap.as_of, floor: snap.floor_usd, traded: multiples.tradedCount, global: Number(multiples.global.toFixed(3)), peers, rows: compact })};\n`);

writeFileSync(join(out, "dossier.json"), buildDossier(out, { text_max_bytes: 65536 }));
console.log(`radar handed in: ${rows.length} pre-token rows, watchlist covered`);
