import { NextResponse } from "next/server";
import { writeDrafts, type Draft } from "@/lib/drafts";
import type { LoopBrief } from "@/data/sample";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// POST /api/draft: Claude writes ads for your product. Needs a Claude key. Body: { brief, round?, kept? }
export async function POST(req: Request) {
  try {
    const { brief, round, kept } = (await req.json()) as { brief: LoopBrief; round?: number; kept?: Draft };
    return NextResponse.json(await writeDrafts(brief, round, kept));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
