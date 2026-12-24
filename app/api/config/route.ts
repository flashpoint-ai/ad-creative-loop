import { NextResponse } from "next/server";
import { getMode } from "@/lib/flashpoint";
import { getClaudeMode } from "@/lib/claude";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ mode: getMode(), claudeMode: getClaudeMode(), maxPerSession: Number(process.env.MAX_USDC_PER_SESSION ?? 5), loopCap: Number(process.env.LOOP_MAX_USDC ?? 5) });
}
