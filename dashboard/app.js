// Token Launch Radar dashboard: board, filters, sorting, and a detail view per protocol.
// Data arrives in data.js (window.RADAR), written by main.ts from the sealed snapshot.
const D = window.RADAR;
// Row layout: [rank, slug, name, category, chains, tvl, change7d, ageDays, implied, peerMultiple, tier]
const rows = D.rows.map((r) => ({ rank: r[0], slug: r[1], name: r[2], cat: r[3], chains: r[4],
  tvl: r[5], chg: r[6], age: r[7], implied: r[8], mult: r[9], tier: r[10] }));
const $ = (id) => document.getElementById(id);
const money = (v) => v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B"
  : v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : "$" + Math.round(v / 1e3) + "K";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const maxImplied = Math.max(...rows.map((r) => r.implied));

$("stats").innerHTML = [
  [rows.length, "PRE-TOKEN RANKED"],
  [rows.filter((r) => r.tier === "watchlist").length, "HOUSE WATCHLIST"],
  [money(rows.reduce((s, r) => s + r.implied, 0)), "TOTAL IMPLIED VALUE"],
  [D.asOf, "SNAPSHOT"],
].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("");

const topPeers = D.peers.slice(0, 5).map(([c, m, n]) => `${c} ${m}× (${n} peers)`).join(" · ");
$("method").innerHTML = `<b>The model:</b> implied value = TVL × peer multiple × damped 7-day momentum
  × log-age maturity × chain breadth. Peer multiples are <b>measured</b> from this snapshot:
  the median market-cap/TVL of the ${D.traded} protocols whose token already trades
  (global median ${D.global}×), per category, shrunk toward the global when a category has few peers.
  Traded protocols calibrate the model; only protocols recording no token are ranked, and
  wrapped/staked/bridged products of traded tokens (WBTC, exchange bridges) are excluded, not ranked.
  <br><b>Highest peer multiples:</b> ${esc(topPeers)}.`;

const cats = [...new Set(rows.map((r) => r.cat))].sort();
$("cat").innerHTML += cats.map((c) => `<option>${esc(c)}</option>`).join("");

// Farm plans mirror lib/model.ts: concrete steps with a cost and a clock, by category.
const PLANS = {
  "Dexs": ["Swap $250+ weekly across 3 pairs; ~$2-8/week in fees, 10 minutes a week.",
    "Provide $500 of LP in the deepest pool for 30+ days; impermanent loss is the real cost.",
    "Use limit orders / aggregator monthly so activity is not one-note volume.",
    "Exit LP within a day if a snapshot date is announced."],
  "Lending": ["Supply $500 and borrow $150 against it; keep health factor above 1.8.",
    "Hold 60+ days, topping up after any 20% collateral drop; ~$5 gas total.",
    "Vote or delegate in governance monthly; 15 minutes, often decisive in allocations.",
    "Repay in stages after any announcement; never leave liquidation risk unattended."],
  "Risk Curators": ["Deposit $500+ into a curated vault for 60-90 days; points weight time, not churn.",
    "Split across two vaults/chains if offered; ~$3-10 in bridge and gas.",
    "Check allocation changes monthly; stay in actively managed vaults.",
    "Withdraw only after a snapshot or season end; early exits forfeit weight."],
  "RWA": ["Complete KYC if required (30-60 minutes) — RWA allocations gate on it.",
    "Hold $500+ of the yield product 90 days; yield is the base-case return.",
    "Reinvest distributions; compounding holders are who snapshots reward.",
    "Watch quarterly for regulated-token news; RWA launches move slowly."],
  "Onchain Capital Allocator": ["Deposit $500+ into a vault for 60+ days; points accrue per dollar-day.",
    "Use its native bridge route once (~$5) to show ecosystem activity.",
    "Stay through one full points season; leaving mid-season resets multipliers.",
    "Claim interim rewards promptly and restake them."],
  "Yield": ["Deposit $500 into the flagship strategy for 45+ days; compare APY vs just holding.",
    "Automate a weekly $25 top-up to build a streak; ~$1-3/week in fees.",
    "Use a second surface (vault + swap, or two chains) to read as a user.",
    "Exit if APY trails the risk-free alternative 2 straight weeks."],
  "Derivatives": ["Trade $1,000+ notional over a month in small clips; budget $10-30 in fees.",
    "Provide $300 to its liquidity vault for 30 days if one exists; read loss terms first.",
    "Keep one position open across a weekend; duration is what perp points measure.",
    "Stop if funding turns deeply negative; no airdrop pays for a blown account."],
  "Payments": ["Route real payments: $100+ a month for 3 months beats one wash transaction.",
    "Hold a $200+ working balance so the wallet shows retention.",
    "Onboard one counterparty or use its card/off-ramp once.",
    "Keep fee records; payment allocations reimburse actual users first."],
};
const DEFAULT_PLAN = ["Use the core product with $500 for 60+ days; time in protocol is verifiable.",
  "One action a week (deposit, swap, vote, claim), ~10 minutes weekly.",
  "Use a second chain or surface if offered; budget $5-15 in fees.",
  "Follow governance monthly; stay positioned until a snapshot is public."];
const planFor = (r) => (PLANS[r.cat] ?? DEFAULT_PLAN)
  .map((s, i) => i === 0 ? s + ` Start on ${r.chains.split("/")[0]}, its largest deployment.` : s);

let selected = rows[0];
function detail(r) {
  selected = r;
  const momentum = (1 + Math.max(-40, Math.min(80, r.chg ?? 0)) / 100 * 0.35).toFixed(3);
  $("detail").innerHTML = `
    <h2>${esc(r.name)} <span class="badge ${r.tier}">${r.tier}</span></h2>
    <div>${esc(r.cat)} · ${esc(r.chains.replaceAll("/", " · "))}</div>
    <h3>IMPLIED LAUNCH VALUE</h3><div class="big">${money(r.implied)}</div>
    <div class="kv"><span>Rank</span><b>#${r.rank} of ${rows.length}</b></div>
    <div class="kv"><span>TVL</span><b>${money(r.tvl)}</b></div>
    <div class="kv"><span>7-day TVL change</span><b>${r.chg == null ? "unreported" : r.chg.toFixed(1) + "%"}</b></div>
    <div class="kv"><span>Tracked, no token</span><b>${r.age} days</b></div>
    <h3>HOW THE NUMBER IS BUILT</h3>
    <div class="kv"><span>Peer multiple (${esc(r.cat)})</span><b>${r.mult}× TVL</b></div>
    <div class="kv"><span>Momentum factor</span><b>${momentum}</b></div>
    <div class="kv"><span>TVL × multiple</span><b>${money(r.tvl * r.mult)}</b></div>
    <p>Calibrated on traded peers in the same snapshot — not a hardcoded list, and not a
    promise that a token ever launches.</p>
    <h3>FARM PLAN — COSTS AND CLOCKS</h3>
    <ol>${planFor(r).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
  document.querySelectorAll("#board tbody tr").forEach((tr) =>
    tr.classList.toggle("sel", tr.dataset.slug === r.slug));
}

function render() {
  const q = $("q").value.toLowerCase(), cat = $("cat").value, tier = $("tier").value;
  let view = rows.filter((r) => (!q || r.name.toLowerCase().includes(q)) &&
    (!cat || r.cat === cat) && (!tier || r.tier === tier));
  const sort = $("sort").value;
  view = view.slice().sort((a, b) => sort === "tvl" ? b.tvl - a.tvl
    : sort === "growth" ? (b.chg ?? -999) - (a.chg ?? -999)
    : sort === "age" ? b.age - a.age : b.implied - a.implied);
  $("count").textContent = `${view.length} protocols`;
  $("board").querySelector("tbody").innerHTML = view.slice(0, 60).map((r) => `
    <tr data-slug="${esc(r.slug)}" class="${selected && r.slug === selected.slug ? "sel" : ""}">
      <td>${r.rank}</td>
      <td><b>${esc(r.name)}</b> <span class="badge ${r.tier}">${r.tier}</span></td>
      <td>${esc(r.cat)}</td><td>${esc(r.chains.split("/").slice(0, 2).join(" · "))}</td>
      <td class="num">${money(r.tvl)}</td>
      <td class="num ${r.chg >= 0 ? "up" : "down"}">${r.chg == null ? "—" : (r.chg >= 0 ? "+" : "") + r.chg.toFixed(1) + "%"}</td>
      <td class="num">${r.age}d</td><td class="num">${r.mult}×</td>
      <td class="num value">${money(r.implied)}
        <div class="bar"><i style="width:${Math.max(2, r.implied / maxImplied * 100)}%"></i></div></td>
      <td>›</td></tr>`).join("");
  document.querySelectorAll("#board tbody tr").forEach((tr) =>
    tr.addEventListener("click", () => detail(rows.find((r) => r.slug === tr.dataset.slug))));
}
["q", "cat", "tier", "sort"].forEach((id) => $(id).addEventListener("input", render));

// Screenshot staging: ?shot=detail picks rank 3, ?shot=filtered shows early-tier Dexs by growth.
const shot = new URLSearchParams(location.search).get("shot");
if (shot === "filtered") { $("tier").value = "early"; $("sort").value = "growth"; }
render();
detail(shot === "detail" ? rows[2] : rows[0]);
