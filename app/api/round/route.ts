import { NextResponse } from "next/server";
import { runRound, type RoundResult } from "@/lib/loop";
import type { LoopBrief } from "@/data/sample";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// POST /api/round: runs the next round. Body: { brief, history, conversationId?, syntheticSize? }
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { brief: LoopBrief; history?: RoundResult[]; conversationId?: string; syntheticSize?: number };
    return NextResponse.json(await runRound(body.brief, body.history ?? [], { conversationId: body.conversationId, syntheticSize: body.syntheticSize }));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
