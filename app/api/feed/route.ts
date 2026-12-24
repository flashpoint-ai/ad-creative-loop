import { NextResponse } from "next/server";
import { getMode } from "@/lib/flashpoint";
import { runRound, type RoundResult } from "@/lib/loop";
import { SAMPLE } from "@/data/sample";

// GET /api/feed: the loop's rounds and final winner as JSON.
// Demo mode runs the sample loop. A live loop costs about 1.61 USDC a round,
// so in live mode store the JSON from your own run instead of calling this.

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET() {
  if (getMode() === "live") {
    return NextResponse.json({ error: "In live mode, store the rounds JSON from your run (Copy JSON in the app, or npm run loop)." }, { status: 501 });
  }
  const rounds: RoundResult[] = [];
  let conversationId: string | undefined;
  for (let i = 0; i < SAMPLE.rounds; i++) {
    const r = await runRound(SAMPLE, rounds, { conversationId });
    rounds.push(r.result);
    conversationId = r.conversationId;
  }
  const last = rounds.at(-1)!;
  const winner = last.ads.find((a) => a.id === last.winnerId);
  return NextResponse.json({ mode: "mock", brand: SAMPLE.brand, goal: SAMPLE.goal, winner, rounds });
}
