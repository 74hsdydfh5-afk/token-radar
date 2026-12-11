// Valuation model: what would a launch be worth if the record stayed as it is?
// Implied value = TVL x peer multiple x momentum x maturity, every input from the snapshot.
// The peer multiple is measured, not asserted: for each category, the median market-cap/TVL
// of protocols in the same snapshot whose token already trades. Traded protocols calibrate
// the model; only protocols that record no token are ranked.
export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; floor_usd: number; protocols: Protocol[]; watchlist: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const median = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

export function peerMultiples(snap: Snapshot) {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snap.protocols) {
    if (!p.mcap_usd || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (ratio <= 0 || ratio > 50) continue; // discard broken records, keep the signal
    all.push(ratio);
    const cat = p.category ?? "Other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(ratio);
  }
  const global = clamp(median(all), 0.05, 2);
  const table: Record<string, { multiple: number; peers: number }> = {};
  for (const [cat, xs] of byCat) {
    // Shrink thin categories toward the global median: 2 peers should not set a price.
    const w = xs.length / (xs.length + 4);
    table[cat] = { multiple: clamp(w * median(xs) + (1 - w) * global, 0.03, 2.5), peers: xs.length };
  }
  return { table, global, tradedCount: all.length };
}

const EXCLUDED_CATS = new Set(["Bridge", "Canonical Bridge", "Liquid Staking",
  "Liquid Restaking", "Restaked BTC", "CEX"]);
export function tierOf(p: Protocol, watchlist: Set<string>): "watchlist" | "early" | "product" {
  if (watchlist.has(p.slug)) return "watchlist";
  const name = p.name.toLowerCase();
  if ((p.category && EXCLUDED_CATS.has(p.category)) ||
      /\b(wrapped|staked|staking)\b/.test(name)) return "product";
  return "early"; // below the house floor: where a radar earns its keep
}

export function valueProtocol(p: Protocol, snap: Snapshot, multiples: ReturnType<typeof peerMultiples>) {
  const cat = p.category ?? "Other";
  const peer = multiples.table[cat] ?? { multiple: multiples.global, peers: 0 };
  // Momentum: a week of TVL change, damped — one week is weather, not climate.
  const momentum = 1 + clamp(p.change_7d ?? 0, -40, 80) / 100 * 0.35;
  // Maturity: longer tracked with no token = more launch optionality, log-scaled, capped.
  const ageDays = p.listed_at
    ? Math.max(0, (Date.parse(snap.as_of) - Date.parse(p.listed_at)) / 86400000) : 365;
  const maturity = clamp(0.72 + 0.14 * Math.log10(ageDays + 10), 0.72, 1.18);
  // Breadth: each extra chain is distribution a launch inherits, worth a little.
  const breadth = 1 + Math.min(p.chains.length - 1, 6) * 0.015;
  const implied = Math.max(1000, Math.round(p.tvl_usd * peer.multiple * momentum * maturity * breadth));
  return { implied, multiple: peer.multiple, peers: peer.peers, momentum, maturity, breadth, ageDays: Math.round(ageDays) };
}

// Farm plans: concrete steps with a cost and a clock, shaped by what the protocol is.
const PLANS: Record<string, string[]> = {
  "Dexs": ["Swap $250+ weekly on {name} across 3 pairs; budget ~$2-8/week in fees and slippage, 10 minutes a week.",
    "Provide $500 of LP in its deepest pool for 30+ days; expect impermanent-loss risk, not a guaranteed yield.",
    "Use its limit-order / aggregator features monthly so activity is not one-note volume.",
    "Track points or fee-switch announcements weekly; exit LP within a day if a snapshot date is announced."],
  "Lending": ["Supply $500 of a major asset on {name} and borrow $150 against it; keep health factor above 1.8.",
    "Hold the position 60+ days, topping up after any 20% collateral drop; cost is opportunity cost plus ~$5 gas.",
    "Vote or delegate in governance if a forum exists; 15 minutes a month, often the difference in allocations.",
    "Repay and withdraw in stages after any token announcement; never leave a liquidation-risk position unattended."],
  "Risk Curators": ["Deposit $500+ into a {name}-curated vault and leave it 60-90 days; curator points usually weight time, not churn.",
    "Split across two vaults/chains if offered; each extra chain costs ~$3-10 in bridge and gas fees.",
    "Check the curator's allocation changes monthly and stay in vaults they actively manage, not legacy ones.",
    "Withdraw only after a snapshot or points-season end is announced; early exits have historically forfeited weight."],
  "RWA": ["Complete KYC if {name} requires it (30-60 minutes, documents ready) — RWA allocations almost always gate on it.",
    "Hold $500+ of its yield product for 90 days; treat the yield, not a token, as the base case return.",
    "Reinvest distributions instead of withdrawing; compounding holders are the cohort snapshots reward.",
    "Watch for regulated-token or equity-conversion news quarterly; RWA launches move slower than DeFi ones."],
  "Onchain Capital Allocator": ["Deposit $500+ into a {name} vault for 60+ days; allocator points typically accrue per dollar-day.",
    "Use its native chain/bridge route once (~$5) so the account shows ecosystem activity, not just a deposit.",
    "Stay through at least one full points season or epoch; leaving mid-season resets most multipliers.",
    "Claim any interim rewards promptly and restake them; unclaimed balances rarely count double."],
  "Yield": ["Deposit $500 into {name}'s flagship strategy for 45+ days; compare its APY against just holding the asset.",
    "Automate one recurring action (weekly $25 top-up) to build a streak; cost ~$1-3/week in fees.",
    "Use a second product surface (vault + swap, or two chains) so the wallet reads as a user, not a farmer.",
    "Exit if APY falls below the risk-free alternative for 2 straight weeks; points rarely pay for negative carry."],
  "Derivatives": ["Trade $1,000+ of notional on {name} over a month in small clips; budget $10-30 in fees, never chase volume.",
    "Provide $300 to its liquidity vault for 30 days if one exists; read the loss-sharing terms first.",
    "Keep one position open across a weekend; duration, not just volume, is what perp points usually measure.",
    "Stop immediately if funding turns deeply negative against you; no airdrop pays for a blown account."],
  "Payments": ["Route real payments through {name}: $100+ a month for 3 months beats one $1,000 wash transaction.",
    "Hold a working balance ($200+) in its account/stablecoin so the wallet shows retention, not pass-through.",
    "Onboard one counterparty or use its card/off-ramp once; network actions are hard to fake and often weighted.",
    "Keep records of fees paid; payment-token allocations have historically reimbursed actual users first."],
};
const DEFAULT_PLAN = [
  "Use {name} with $500 for 60+ days in its core product; time in protocol is the metric snapshots can verify.",
  "Do one action a week (deposit, swap, vote or claim) so activity spans the whole season, ~10 minutes weekly.",
  "Use a second chain or product surface if offered; budget $5-15 total in bridge and gas fees.",
  "Follow its governance/announcements monthly and stay positioned until a snapshot date is public."];

export function farmSteps(p: Protocol): string[] {
  const plan = PLANS[p.category ?? ""] ?? DEFAULT_PLAN;
  const chain = p.chains[0] ?? "its home chain";
  return plan.map((s) => s.replaceAll("{name}", p.name) +
    (s === plan[0] ? ` Start on ${chain}, its largest deployment.` : ""));
}

export function buildBoard(snap: Snapshot) {
  const multiples = peerMultiples(snap);
  const watchlist = new Set(snap.watchlist);
  const rows = snap.protocols
    // Records no token, and is not a wrapped/staked/bridged product of one that trades:
    // WBTC and exchange bridges are not launches waiting to happen, so they are not ranked.
    .filter((p) => !p.gecko_id && !p.symbol && tierOf(p, watchlist) !== "product")
    .map((p) => {
      const v = valueProtocol(p, snap, multiples);
      return {
        slug: p.slug, name: p.name, category: p.category ?? "Other", chains: p.chains,
        tvl_usd: p.tvl_usd, change_7d: p.change_7d, age_days: v.ageDays,
        implied_value_usd: v.implied, peer_multiple: Number(v.multiple.toFixed(3)),
        peer_count: v.peers, momentum: Number(v.momentum.toFixed(3)),
        maturity: Number(v.maturity.toFixed(3)), tier: tierOf(p, watchlist),
        farm_steps: farmSteps(p),
      };
    })
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd)
    .map((r, i) => ({ rank: i + 1, ...r }));
  return { rows, multiples };
}
