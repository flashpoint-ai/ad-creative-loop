// Runs the whole loop in mock mode and checks each round. No network, no spend.
//   npm test
process.env.FLASHPOINT_MODE = "mock";
process.env.MOCK_DELAY_MS = "0";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.CLAUDE_MODE;
delete process.env.VERCEL;

import { runRound, canAfford, parseScores, writeBrief, designBrief, extraBrief, ROUND_COST, type RoundResult, type Ad } from "../lib/loop";
import { isSample, SAMPLE } from "../data/sample";
import { draftPrompt, readDrafts, surveyPrompt, writeDrafts, DRAFT_SYSTEM } from "../lib/drafts";
import { getClaudeMode } from "../lib/claude";
import { checkPanelArgs } from "../lib/mock";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failures++;
};

const history: RoundResult[] = [];
let conversationId: string | undefined;
for (let i = 0; i < SAMPLE.rounds; i++) {
  const r = await runRound(SAMPLE, history, { conversationId });
  check(r.mode === "mock" && r.costUsdc === 0, `round ${r.result.round}: mock, no spend (${r.calls.map((c) => c.tool).join(", ")})`);
  check(r.result.ads.length === SAMPLE.perRound, `round ${r.result.round}: ${SAMPLE.perRound} ads tested`);
  history.push(r.result);
  conversationId = r.conversationId;
}

const [r1, r2, r3] = history;
check(!r1.ads.some((a) => a.isControl), "round 1 has no control");
check(r2.ads[0].isControl === true && r2.ads[0].id === r1.winnerId, "round 2 re-tests round 1's winner as the control");
check(r3.ads[0].isControl === true && r3.ads[0].id === r2.winnerId, "round 3 re-tests round 2's winner as the control");
check(r2.beatControl === true && r3.beatControl === true, "new ads beat the control in rounds 2 and 3");
const best = (r: RoundResult) => Math.max(...r.scores.map((s) => s.wouldClick));
check(best(r1) < best(r2) && best(r2) < best(r3), `would-click climbs: ${best(r1)}% > ${best(r2)}% > ${best(r3)}%`);
check(new Set(history.flatMap((r) => r.ads.filter((a) => !a.isControl).map((a) => a.id))).size === 10, "every new ad gets its own id");
check(/What held them back: a subscription feels like a trap/.test(writeBrief(SAMPLE, 2, 3, r1)), "round 2 writer gets round 1's objections");
check(/DRAFT/.test(designBrief(SAMPLE, 1, r1.ads)), "ad test stays a draft");
check(/Do not run, publish or buy/.test(writeBrief(SAMPLE, 1, 4)), "writer never runs ads");
const w = r3.ads.find((a) => a.id === r3.winnerId)!;
check(/QUOTE ONLY/.test(extraBrief("real", SAMPLE, w)) && /Do NOT confirm/.test(extraBrief("real", SAMPLE, w)), "real-people step is quote only");
check(/Do NOT launch/.test(extraBrief("ads", SAMPLE, w)), "ad test plan never launches");

// The winner is always the top would-click score, even if the agent names another.
const ads: Ad[] = [{ id: "R1-A", round: 1, headline: "a", body: "" }, { id: "R1-B", round: 1, headline: "b", body: "" }];
const fake = "```json\n" + JSON.stringify({ winnerId: "R1-A", scores: [{ id: "R1-A", wouldClick: 20, appeal: 30, firstChoice: 40 }, { id: "R1-B", wouldClick: 35, appeal: 40, firstChoice: 60 }] }) + "\n```";
check(parseScores(fake, ads)?.winnerId === "R1-B", "winner is recomputed from the scores");
check(parseScores("no json", ads) === undefined, "reply without JSON gives no scores");

// Spend cap: a round is only allowed if it fits under the cap.
check(canAfford(0, 5, "live") && canAfford(ROUND_COST * 2, 5, "live") && !canAfford(ROUND_COST * 3, 5, "live"), "cap of 5 USDC allows 3 rounds, not 4");
check(canAfford(100, 0, "mock"), "demo mode is never capped");

let threw = false;
try {
  await runRound(SAMPLE, history);
} catch {
  threw = true;
}
check(threw, "stops after the last round");

// Panel actions were renamed (create_and_run -> synth_create_and_run, Dec 2026).
let oldNameRejected = false;
try { checkPanelArgs({ action: "create_and_run", name: "x", num_respondents: 10, research_objective: "x" }); } catch { oldNameRejected = true; }
check(oldNameRejected, "panel rejects the old create_and_run action name");

// Your own product never gets the demo's canned ads or scores.
const failsWith = async (run: () => Promise<unknown>) => run().then(() => "", (e: Error) => e.message);
const mine = { ...SAMPLE, brand: "Mine", product: "A real product" };
check(isSample({ ...SAMPLE, rounds: 1 }) && !isSample(mine), "only the made-up brand counts as the sample");
check(/only knows Northpine/.test(await failsWith(() => runRound(mine, []))), "the demo refuses a real product instead of making up scores");
check(/3 rounds/.test(await failsWith(() => runRound({ ...SAMPLE, rounds: 5 }, history))), "the demo stops at the rounds it has");

// A pasted key turns Claude on locally, never on a public URL by itself.
check(getClaudeMode() === "off" && /Paste a Claude key/.test(await failsWith(() => writeDrafts(mine))), "no key: says how to add one");
process.env.ANTHROPIC_API_KEY = "test";
check(getClaudeMode() === "live", "a pasted key turns Claude on");
process.env.VERCEL = "1";
check(getClaudeMode() === "off", "on Vercel a key alone does nothing");
process.env.CLAUDE_MODE = "live";
check(getClaudeMode() === "live", "on Vercel CLAUDE_MODE=live turns it on");

// Claude's ads: parsed, checked for length, and never scored.
const reply = "```json\n" + JSON.stringify({ ads: [{ headline: "Short one", body: "Fine.", angle: "price", strength: "Clear.", objection: "Is it good?" }, { headline: "one two three four five six seven eight nine", body: "x", objection: "Too long." }, { headline: "" }] }) + "\n```";
const drafts = readDrafts(reply, 1, 4);
check(drafts.length === 2 && drafts[0].id === "V1-A" && !drafts[0].tooLong && drafts[1].tooLong, "reads Claude's ads and flags the ones over the word limit");
check(readDrafts("no json", 1, 4).length === 0, "a reply without ads gives none");
check(/Do not score or rank/.test(DRAFT_SYSTEM) && /Never invent/.test(DRAFT_SYSTEM), "Claude is told not to score or invent facts");
check(/We're keeping this ad: "Short one"/.test(draftPrompt(mine, 4, drafts[0])) && /Is it good\?/.test(draftPrompt(mine, 4, drafts[0])), "the next round builds on the ad you kept");
const sp = surveyPrompt(mine, 1, drafts);
check(sp.includes("Short one") && /DRAFT/.test(sp) && /until I say yes/.test(sp), "the survey prompt has your ads and waits for your OK");

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
