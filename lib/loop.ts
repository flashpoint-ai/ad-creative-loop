// The Ad Creative Loop. Each round is four Flashpoint MCP calls:
//
//   write  -> chat drafts new ad variants. Round 1 works from the brief. Later
//             rounds start from the last winner and what people disliked.
//   design -> tool_survey builds a short ad test: rate each ad, then pick one.
//             Draft only, nothing is sent.
//   panel  -> panel runs AI personas matching the audience through the test.
//   score  -> tool_survey ranks the ads with reasons and quotes, as JSON.
//
// From round 2 on, last round's winner stays in the test as a control, so you
// can see whether the new ads actually beat it.
//
// Live cost (public wallet prices): 0.01 + 0.50 + up to 0.60 + 0.50 = about
// 1.61 USDC per round. The loop stops before a round that would pass the cap.

import { getClient, type FlashpointClient } from "./flashpoint";
import { isSample, SAMPLE, type LoopBrief } from "@/data/sample";
import { cleanReply } from "./reply";

export type Ad = {
  id: string;
  round: number;
  headline: string;
  body: string;
  /** The idea behind it, in a few words. */
  angle?: string;
  /** The ad it was built from, if any. */
  parentId?: string;
  /** Last round's winner, re-tested as a control. */
  isControl?: boolean;
};

export type AdScore = {
  id: string;
  /** % who'd definitely or probably click. The number the loop climbs. */
  wouldClick: number;
  /** % rating it 4 or 5 out of 5. */
  appeal: number;
  /** % picking it as the best ad when shown all of them. */
  firstChoice: number;
};

export type RoundResult = {
  round: number;
  ads: Ad[];
  scores: AdScore[];
  winnerId: string;
  why: string;
  /** What people liked about the winner. Fed into the next round. */
  likes: string[];
  /** What held people back. Fed into the next round. */
  objections: string[];
  quotes: { adId: string; tone: "positive" | "negative"; quote: string }[];
  /** True when a new ad beat last round's winner. */
  beatControl?: boolean;
  surveyId?: string;
  n: number;
  source: "synthetic" | "real";
  /** USDC spent on this round (0 in demo mode). */
  costUsdc?: number;
};

export type LoopCall = { step: "write" | "design" | "panel" | "score"; tool: string; brief: string; text: string; costUsdc: number };

export type RoundOutput = {
  result: RoundResult;
  calls: LoopCall[];
  costUsdc: number;
  conversationId?: string;
  mode: "mock" | "live";
};

/** Estimated live cost of one round, in USDC. */
export const ROUND_COST = 0.01 + 0.5 + 0.6 + 0.5;

const env = (k: string, fallback = "") => process.env[k]?.trim() || fallback;

/** The loop's own spend cap (USDC). The client's per-session cap still applies too. */
export const loopCap = () => Number(env("LOOP_MAX_USDC", "5"));

/** True if one more round fits under the cap. Demo mode always fits. */
export const canAfford = (spent: number, cap: number, mode: "mock" | "live") => mode === "mock" || spent + ROUND_COST <= cap + 1e-9;

const adLine = (a: Ad) => `Ad ${a.id}${a.isControl ? " (control, last round's winner)" : ""}: "${a.headline}" ${a.body}`;

export function writeBrief(brief: LoopBrief, round: number, count: number, last?: RoundResult): string {
  const winner = last?.ads.find((a) => a.id === last.winnerId);
  return [
    `Round ${round} of an ad creative loop. Write ${count} new text ads (a headline up to 8 words and one line up to 16 words).`,
    `Brand: ${brief.brand}`,
    `Product: ${brief.product}`,
    `Audience: ${brief.audience}`,
    `Goal: ${brief.goal}`,
    brief.rules ? `Rules: ${brief.rules}` : "",
    winner && last
      ? [
          `Last round's winner (${last.scores.find((s) => s.id === winner.id)?.wouldClick ?? "?"}% would click): "${winner.headline}" ${winner.body}`,
          last.likes.length ? `What people liked: ${last.likes.join("; ")}` : "",
          last.objections.length ? `What held them back: ${last.objections.join("; ")}` : "",
          `Keep what works in the winner and fix what held people back. Make each new ad try a different fix.`,
        ]
          .filter(Boolean)
          .join("\n")
      : `Make each ad try a different angle (for example price, convenience, quality, routine).`,
    `Do not run, publish or buy any ads.`,
    "End with one ```json code block in exactly this shape:",
    `{ "ads": [ { "headline": "...", "body": "...", "angle": "a few words" } ] }`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function designBrief(brief: LoopBrief, round: number, ads: Ad[]): string {
  return [
    `Ad test, round ${round}. Brand: ${brief.brand}. Audience: ${brief.audience}. Goal: ${brief.goal}.`,
    `Design a short ad test. Keep it a DRAFT. Do not publish, recruit or send anything.`,
    `- Screen for the audience above.`,
    `- Show each ad on its own, order randomized: how likely are you to click (5-point), how appealing is it (1 to 5), and one open end "what made you want to click, or not?"`,
    `- Then show all ads together and ask which one they'd most likely click.`,
    `The ads:`,
    ...ads.map(adLine),
    `Run surveycheck and publish readiness. Reply with the question list and the survey_id.`,
  ].join("\n");
}

export function panelBrief(brief: LoopBrief, size: number, surveyId?: string): string {
  return [
    `Create a synthetic panel of ${size} personas matching: ${brief.audience}.`,
    `Run them through survey ${surveyId ?? "(the draft from this conversation)"}. Tag responses as synthetic. Do not recruit real people.`,
  ].join("\n");
}

export const SCORE_SCHEMA_EXAMPLE = `{
  "winnerId": "R2-C",
  "why": "One sentence with numbers.",
  "scores": [ { "id": "R2-C", "wouldClick": 51, "appeal": 63, "firstChoice": 34 } ],
  "likes": ["..."],
  "objections": ["..."],
  "quotes": [ { "adId": "R2-C", "tone": "positive", "quote": "..." } ]
}`;

export function scoreBrief(round: number, ads: Ad[]): string {
  return [
    `Analyze the ad test for round ${round} (synthetic responses${round > 1 ? "; the control is last round's winner" : ""}).`,
    ...ads.map(adLine),
    `For each ad give would-click % (top 2 box), appeal % (top 2 box) and first choice %.`,
    `Name the winner by would-click and say why in one sentence with numbers.${round > 1 ? " Say whether any new ad beat the control." : ""}`,
    `List up to 3 things people liked about the winner and up to 3 things that held people back from clicking, across all ads.`,
    `Give one short quote for the winner and one for the weakest ad.`,
    "End with one ```json code block in exactly this shape (percentages 0 to 100, ids exactly as given):",
    SCORE_SCHEMA_EXAMPLE,
  ].join("\n");
}

export const lastJson = (text: string): unknown => {
  const raw = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].at(-1)?.[1];
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};
export const stripJson = (text: string) => text.replace(/```json[\s\S]*?```\s*$/, "").trim();
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function parseAds(text: string): Pick<Ad, "headline" | "body" | "angle">[] {
  const j = lastJson(text) as { ads?: { headline?: unknown; body?: unknown; angle?: unknown }[] } | undefined;
  return (j?.ads ?? [])
    .filter((a) => typeof a.headline === "string" && a.headline.trim())
    .map((a) => ({ headline: String(a.headline).trim(), body: String(a.body ?? "").trim(), angle: a.angle ? String(a.angle) : undefined }));
}

export function parseScores(text: string, ads: Ad[]): Omit<RoundResult, "round" | "ads" | "n" | "source" | "surveyId" | "costUsdc"> | undefined {
  const j = lastJson(text) as Partial<RoundResult> | undefined;
  if (!j || !Array.isArray(j.scores)) return undefined;
  const ids = new Set(ads.map((a) => a.id));
  const scores = j.scores.filter((s) => ids.has(s.id) && isNum(s.wouldClick) && isNum(s.appeal) && isNum(s.firstChoice));
  if (scores.length !== ads.length) return undefined;
  // The winner is the top would-click score, whatever the agent named.
  const best = [...scores].sort((a, b) => b.wouldClick - a.wouldClick)[0];
  const control = ads.find((a) => a.isControl);
  return {
    scores,
    winnerId: best.id,
    why: typeof j.why === "string" ? j.why : "",
    likes: j.likes ?? [],
    objections: j.objections ?? [],
    quotes: (j.quotes ?? []).filter((q) => ids.has(q.adId)),
    beatControl: control ? best.id !== control.id : undefined,
  };
}

/** Runs one full round: write, design, panel, score. */
export async function runRound(
  brief: LoopBrief,
  history: RoundResult[],
  opts: { conversationId?: string; syntheticSize?: number; client?: FlashpointClient } = {},
): Promise<RoundOutput> {
  if (!brief.product?.trim() || !brief.audience?.trim()) throw new Error("Describe the product and the audience first.");
  const perRound = Math.max(2, Math.min(6, brief.perRound || 4));
  const round = history.length + 1;
  if (round > Math.max(1, Math.min(6, brief.rounds || 3))) throw new Error("All rounds are done.");

  const client = opts.client ?? (await getClient());
  if (client.mode === "mock") {
    if (!isSample(brief)) throw new Error("The demo only knows Northpine. Paste a Claude key to write ads for your own product, or add a Flashpoint wallet to test them.");
    if (round > SAMPLE.rounds) throw new Error(`The demo has ${SAMPLE.rounds} rounds.`);
  }
  // Serverless instances forget what they spent, so also count what earlier rounds report.
  const spentSoFar = Math.max(client.spentUsdc(), history.reduce((a, r) => a + (r.costUsdc ?? 0), 0));
  if (!canAfford(spentSoFar, loopCap(), client.mode)) {
    throw new Error(`Spend cap reached: ${spentSoFar.toFixed(2)} of ${loopCap()} USDC spent, and a round costs about ${ROUND_COST.toFixed(2)}. Raise LOOP_MAX_USDC to continue.`);
  }

  const size = Math.min(200, opts.syntheticSize ?? 150);
  const last = history.at(-1);
  const prevWinner = last?.ads.find((a) => a.id === last.winnerId);
  const control: Ad | undefined = prevWinner ? { ...prevWinner, isControl: true } : undefined;
  const newCount = control ? perRound - 1 : perRound;
  const calls: LoopCall[] = [];
  let conversationId = opts.conversationId;

  // 1. Write
  const wBrief = writeBrief(brief, round, newCount, last);
  const w = await client.callTool("chat", { brief: wBrief });
  calls.push({ step: "write", tool: "chat", brief: wBrief, text: stripJson(cleanReply(w.text)), costUsdc: w.costUsdc });
  const drafted = parseAds(cleanReply(w.text)).slice(0, newCount);
  if (drafted.length < 1) throw new Error("The writer returned no ads. Try the round again.");
  const ads: Ad[] = [
    ...(control ? [control] : []),
    ...drafted.map((a, i) => ({ ...a, id: `R${round}-${String.fromCharCode(66 - (control ? 0 : 1) + i)}`, round, parentId: control?.id })),
  ];

  // 2. Design
  const dBrief = designBrief(brief, round, ads);
  const d = await client.callTool("tool_survey", { brief: dBrief, ...(conversationId ? { conversation_id: conversationId } : {}) });
  conversationId = d.conversationId ?? conversationId;
  const surveyId = d.surveyId;
  calls.push({ step: "design", tool: "tool_survey", brief: dBrief, text: d.text, costUsdc: d.costUsdc });

  // 3. Panel
  const pBrief = panelBrief(brief, size, surveyId);
  const p = await client.callTool("panel", {
    action: "synth_create_and_run",
    name: `Ad test, round ${round}`,
    num_respondents: size,
    research_objective: pBrief,
    survey_id: surveyId,
  });
  calls.push({ step: "panel", tool: "panel", brief: pBrief, text: p.text, costUsdc: p.costUsdc });

  // 4. Score
  const sBrief = scoreBrief(round, ads);
  const s = await client.callTool("tool_survey", { brief: sBrief, ...(conversationId ? { conversation_id: conversationId } : {}), ...(surveyId ? { survey_id: surveyId } : {}) });
  calls.push({ step: "score", tool: "tool_survey", brief: sBrief, text: stripJson(cleanReply(s.text)), costUsdc: s.costUsdc });
  const scored = parseScores(cleanReply(s.text), ads);
  if (!scored) throw new Error("The scoring reply had no usable scores. Try the round again.");

  const costUsdc = Number(calls.reduce((a, c) => a + c.costUsdc, 0).toFixed(4));
  return {
    result: { round, ads, ...scored, surveyId, n: size, source: "synthetic", costUsdc },
    calls,
    costUsdc,
    conversationId,
    mode: client.mode,
  };
}

/** Optional steps after the last round. Both are plan or quote only. */
export function extraBrief(kind: "real" | "ads", brief: LoopBrief, winner: Ad, runnerUp?: Ad): string {
  if (kind === "real") {
    return [
      `Before we spend on ads, we want to confirm the winning ad with real people.`,
      `Ad: "${winner.headline}" ${winner.body}`,
      `Audience: 100 real respondents matching: ${brief.audience}.`,
      `Get a price QUOTE ONLY to recruit them (Prolific or Dynata, whichever fits) for the last ad test survey, with feasibility and field time.`,
      `Do NOT confirm, check out or charge anything.`,
    ].join("\n");
  }
  return [
    `Plan a small market experiment on Meta Ads to test these two ads against each other with real people.`,
    `Ad 1: "${winner.headline}" ${winner.body}`,
    runnerUp ? `Ad 2: "${runnerUp.headline}" ${runnerUp.body}` : "",
    `Brand: ${brief.brand}. Audience: ${brief.audience}. Goal: ${brief.goal}, measured per dollar.`,
    `Give me the launch plan, a suggested budget and duration, and how we'd read the result.`,
    `Do NOT launch, publish or spend anything. Plan and quote only.`,
  ]
    .filter(Boolean)
    .join("\n");
}
