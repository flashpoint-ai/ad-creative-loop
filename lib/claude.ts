// Claude writes ads for your own product. It calls the Claude API with your key, billed to your account.
// Docs: https://platform.claude.com/docs

import Anthropic from "@anthropic-ai/sdk";

const env = (k: string, fallback = "") => process.env[k]?.trim() || fallback;

/**
 * CLAUDE_MODE wins if you set it. If you don't, a pasted key turns Claude on when the
 * app runs on your computer. A Vercel URL is public, so there you opt in with CLAUDE_MODE=live.
 */
export function getClaudeMode(): "off" | "live" {
  const mode = env("CLAUDE_MODE");
  if (mode) return mode === "live" ? "live" : "off";
  return env("ANTHROPIC_API_KEY") && !process.env.VERCEL ? "live" : "off";
}

export const CLAUDE_MODEL = () => env("CLAUDE_MODEL", "claude-opus-5-6");

export type ClaudeResult = { text: string; inputTokens: number; outputTokens: number };

export async function askClaude(opts: { system: string; prompt: string }): Promise<ClaudeResult> {
  if (getClaudeMode() !== "live") throw new Error("Paste a Claude key into .env.local to write ads for your own product. See the README.");
  if (!env("ANTHROPIC_API_KEY")) throw new Error("CLAUDE_MODE=live needs ANTHROPIC_API_KEY in .env.local or your Vercel project settings.");

  const msg = await new Anthropic().beta.messages
    .stream({
      model: CLAUDE_MODEL(),
      // If a safety classifier declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: env("CLAUDE_EFFORT", "medium") as "low" | "medium" | "high" },
      system: opts.system,
      messages: [{ role: "user", content: opts.prompt }],
    })
    .finalMessage();

  if (msg.stop_reason === "refusal") throw new Error("Claude declined this request. Try rewording the brief.");
  if (msg.stop_reason === "max_tokens") throw new Error("Claude's reply was cut off. Try again.");
  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  if (!text.trim()) throw new Error("Claude returned no text. Try again.");
  return { text, inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens };
}
