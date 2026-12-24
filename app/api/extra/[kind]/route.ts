import { NextResponse } from "next/server";
import { getClient } from "@/lib/flashpoint";
import { extraBrief, type RoundResult } from "@/lib/loop";
import type { LoopBrief } from "@/data/sample";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// POST /api/extra/real: quote to confirm the winner with real people (quote only).
// POST /api/extra/ads:  plan a small real ad test of the top 2 (plan only).
export async function POST(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  if (kind !== "real" && kind !== "ads") return NextResponse.json({ error: `Unknown step "${kind}".` }, { status: 404 });
  try {
    const { brief, history, conversationId } = (await req.json()) as { brief: LoopBrief; history: RoundResult[]; conversationId?: string };
    const last = history?.at(-1);
    if (!last) throw new Error("Run at least one round first.");
    const ranked = [...last.scores].sort((a, b) => b.wouldClick - a.wouldClick).map((s) => last.ads.find((a) => a.id === s.id)!);
    const text = extraBrief(kind, brief, ranked[0], ranked[1]);
    const client = await getClient();
    const res =
      kind === "real"
        ? await client.callTool("tool_survey", { brief: text, ...(conversationId ? { conversation_id: conversationId } : {}), ...(last.surveyId ? { survey_id: last.surveyId } : {}) })
        : await client.callTool("chat", { brief: text });
    return NextResponse.json({ kind, tool: kind === "real" ? "tool_survey" : "chat", brief: text, text: res.text, costUsdc: res.costUsdc, mode: client.mode });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
