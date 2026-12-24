// Writing ads for your own product with just a Claude key. You are the judge here:
// Claude writes, says what each ad depends on, and you keep the one you like.
// It gives no scores and picks no winner. Only people can do that, so each round
// also comes with a survey prompt that tests the ads with real people.

import type { LoopBrief } from "@/data/sample";
import { askClaude } from "./claude";
import { handoffPrompt } from "./handoff";
import { designBrief, lastJson, type Ad } from "./loop";

export type Draft = Ad & {
  /** The most useful thing about it for this audience. */
  strength: string;
  /** What a doubtful reader would say. */
  objection: string;
  /** Checked in code: over the word limits it was given. */
  tooLong: boolean;
};

export type DraftRound = { round: number; kept?: Draft; drafts: Draft[]; surveyPrompt: string; inputTokens: number; outputTokens: number };

export const MAX_HEADLINE_WORDS = 8;
export const MAX_BODY_WORDS = 16;

export const DRAFT_SYSTEM = [
  "You write short text ads and review them honestly before anyone spends money on them.",
  "Use only facts from the brief. Never invent a price, number, award, review, guarantee or feature.",
  "Do not score or rank the ads, pick a favorite, or say how people will react. You can't know that.",
  "Write short, plain sentences.",
].join("\n");

export function draftPrompt(brief: LoopBrief, count: number, kept?: Draft): string {
  return [
    `Write ${count} text ads. Each has a headline of up to ${MAX_HEADLINE_WORDS} words and one line of up to ${MAX_BODY_WORDS} words.`,
    brief.brand.trim() ? `Brand: ${brief.brand}` : "",
    `Product: ${brief.product}`,
    `Audience: ${brief.audience}`,
    brief.goal.trim() ? `Goal: ${brief.goal}` : "",
    brief.rules?.trim() ? `Rules: ${brief.rules}` : "",
    kept
      ? `We're keeping this ad: "${kept.headline}" ${kept.body}\nThe doubt it leaves open: ${kept.objection}\nKeep what works in it. Make each new ad answer that doubt, or another likely one, in a different way.`
      : `Make each ad try a different angle (for example price, convenience, quality, routine).`,
    `For each ad, also give its angle in a few words, its main strength for this audience, and the likeliest objection from a doubtful reader. One sentence each.`,
    "Reply with only one ```json code block in exactly this shape:",
    `{ "ads": [ { "headline": "...", "body": "...", "angle": "...", "strength": "...", "objection": "..." } ] }`,
  ]
    .filter(Boolean)
    .join("\n");
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function readDrafts(text: string, round: number, count: number, kept?: Draft): Draft[] {
  const j = lastJson(text) as { ads?: unknown } | undefined;
  const rows = Array.isArray(j?.ads) ? (j.ads as Record<string, unknown>[]) : [];
  return rows
    .filter((a) => a && str(a.headline) && str(a.objection))
    .slice(0, count)
    .map((a, i) => ({
      id: `V${round}-${String.fromCharCode(65 + i)}`,
      round,
      headline: str(a.headline),
      body: str(a.body),
      angle: str(a.angle) || undefined,
      parentId: kept?.id,
      strength: str(a.strength),
      objection: str(a.objection),
      tooLong: words(str(a.headline)) > MAX_HEADLINE_WORDS || words(str(a.body)) > MAX_BODY_WORDS,
    }));
}

/** A ready-to-paste prompt that tests these ads with real people. */
export const surveyPrompt = (brief: LoopBrief, round: number, ads: Ad[]) => handoffPrompt(designBrief(brief, round, ads));

export async function writeDrafts(brief: LoopBrief, round = 1, kept?: Draft): Promise<DraftRound> {
  if (!brief.product?.trim() || !brief.audience?.trim()) throw new Error("Describe the product and the audience first.");
  const count = Math.max(2, Math.min(6, brief.perRound || 4));
  const r = await askClaude({ system: DRAFT_SYSTEM, prompt: draftPrompt(brief, count, kept) });
  const drafts = readDrafts(r.text, round, count, kept);
  if (!drafts.length) throw new Error("Claude's reply had no usable ads. Try again.");
  return { round, kept, drafts, surveyPrompt: surveyPrompt(brief, round, kept ? [kept, ...drafts] : drafts), inputTokens: r.inputTokens, outputTokens: r.outputTokens };
}
