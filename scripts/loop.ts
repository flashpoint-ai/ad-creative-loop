// Run the ad loop from your terminal. Demo mode by default.
//   npm run loop                                            the made-up demo
//   npm run loop -- --product "..." --audience "..."        your product (needs a Claude key in .env.local)
//   npm run loop -- --keep V1-B                             write another round from the ad you like
//   FLASHPOINT_MODE=live npm run loop   (reads WALLET_PRIVATE_KEY and caps from .env.local)
// Writes the rounds as JSON to ad-loop-result.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Load .env.local without extra packages.
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const { runRound, ROUND_COST } = await import("../lib/loop");
const { SAMPLE, isSample } = await import("../data/sample");
const { getMode } = await import("../lib/flashpoint");
const { writeDrafts } = await import("../lib/drafts");
type DraftRound = Awaited<ReturnType<typeof writeDrafts>>;

const args = process.argv.slice(2);
const opt = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : undefined;
};
const mine = opt("product") || opt("audience") || opt("brand");
const brief = mine
  ? { ...SAMPLE, brand: opt("brand") ?? "", product: opt("product") ?? "", audience: opt("audience") ?? "", goal: opt("goal") ?? "", rules: opt("rules") ?? "" }
  : SAMPLE;

// Your own product without a Flashpoint wallet: Claude writes, you pick, and you get a survey prompt.
const DRAFT_FILE = "ad-drafts.json";
const keep = opt("keep");
if (keep || (!isSample(brief) && getMode() === "mock")) {
  try {
    const saved = keep && existsSync(DRAFT_FILE) ? (JSON.parse(readFileSync(DRAFT_FILE, "utf8")) as { brief: typeof brief; rounds: DraftRound[] }) : undefined;
    if (keep && !saved) throw new Error(`No ${DRAFT_FILE} yet. Run it with --product and --audience first.`);
    const kept = saved?.rounds.flatMap((r) => r.drafts).find((d) => d.id === keep);
    if (keep && !kept) throw new Error(`No ad called ${keep} in ${DRAFT_FILE}.`);
    const rounds = saved?.rounds ?? [];
    const out = await writeDrafts(saved?.brief ?? brief, rounds.length + 1, kept);
    console.log(`Round ${out.round}\n`);
    for (const d of out.drafts) console.log(`  ${d.id}  "${d.headline}" ${d.body}\n        Likely objection: ${d.objection}\n`);
    writeFileSync(DRAFT_FILE, JSON.stringify({ brief: saved?.brief ?? brief, rounds: [...rounds, out] }, null, 2));
    console.log(`Like one? Run: npm run loop -- --keep ${out.drafts[0].id}\n\nTo ask real people, paste this into an agent with the Flashpoint MCP:\n\n${out.surveyPrompt}\n\nSaved ${DRAFT_FILE}`);
  } catch (err) {
    console.log(`Stopped: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
  process.exit(0);
}

type RoundResult = Awaited<ReturnType<typeof runRound>>["result"];

const history: RoundResult[] = [];
let conversationId: string | undefined;
let spent = 0;
console.log(`${brief.brand}: ${brief.rounds} rounds, ${brief.perRound} ads each (about ${ROUND_COST.toFixed(2)} USDC a round when live)\n`);

for (let i = 0; i < brief.rounds; i++) {
  let out;
  try {
    out = await runRound(brief, history, { conversationId });
  } catch (err) {
    console.log(`Stopped: ${err instanceof Error ? err.message : String(err)}`);
    break;
  }
  const r = out.result;
  history.push(r);
  conversationId = out.conversationId;
  spent += out.costUsdc;
  console.log(`Round ${r.round}${out.mode === "live" ? `  (${out.costUsdc.toFixed(2)} USDC)` : "  (demo)"}`);
  for (const s of [...r.scores].sort((a, b) => b.wouldClick - a.wouldClick)) {
    const ad = r.ads.find((a) => a.id === s.id)!;
    const bar = "#".repeat(Math.round(s.wouldClick / 4));
    console.log(`  ${s.id === r.winnerId ? ">" : " "} ${s.id.padEnd(5)} ${String(s.wouldClick).padStart(3)}% ${bar.padEnd(25)} "${ad.headline}"${ad.isControl ? "  [control]" : ""}`);
  }
  if (r.objections.length) console.log(`  Held back: ${r.objections.join("; ")}`);
  console.log("");
}

const last = history.at(-1);
if (last) {
  const w = last.ads.find((a) => a.id === last.winnerId)!;
  console.log(`Winner: "${w.headline}" ${w.body}`);
  console.log(`Total spent: ${spent.toFixed(2)} USDC`);
  writeFileSync("ad-loop-result.json", JSON.stringify({ brand: brief.brand, winner: w, rounds: history }, null, 2));
  console.log("Saved ad-loop-result.json");
}
