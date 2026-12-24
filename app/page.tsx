"use client";

import { useEffect, useRef, useState } from "react";
import { isSample, SAMPLE, type LoopBrief } from "@/data/sample";
import type { Draft, DraftRound } from "@/lib/drafts";
import type { RoundOutput, RoundResult } from "@/lib/loop";
import { ClimbChart, Lineage, RoundView } from "./loop-view";
import { DraftsView } from "./draft-view";
import { Credits, FlashpointMark } from "./credits";

type Config = { mode: "mock" | "live"; claudeMode: "off" | "live"; maxPerSession: number; loopCap: number };
type Extra = { kind: "real" | "ads"; tool: string; brief: string; text: string; costUsdc: number; mode: "mock" | "live" };

const BLANK: LoopBrief = { ...SAMPLE, brand: "", product: "", audience: "", goal: "", rules: "" };

const ROUND_STEPS = [
  { tool: "chat", label: "Write new ads" },
  { tool: "tool_survey", label: "Draft the ad test" },
  { tool: "panel", label: "Run synthetic people" },
  { tool: "tool_survey", label: "Score and pick the winner" },
];

export default function Home() {
  const [config, setConfig] = useState<Config | null>(null);
  const [brief, setBrief] = useState<LoopBrief>(SAMPLE);
  const [rounds, setRounds] = useState<RoundResult[]>([]);
  const [outputs, setOutputs] = useState<RoundOutput[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extras, setExtras] = useState<Partial<Record<"real" | "ads", Extra>>>({});
  const [copied, setCopied] = useState(false);
  const [drafts, setDrafts] = useState<DraftRound[]>([]);
  const barRef = useRef<HTMLElement>(null);
  const briefRef = useRef<HTMLElement>(null);
  const loopRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLElement>(null);

  // Scroll below the sticky bar. (window.scrollTo, not scrollIntoView, so it also behaves inside an iframe.)
  const jump = (el: HTMLElement | null) => {
    if (!el) return;
    const offset = (barRef.current?.offsetHeight ?? 0) + 24;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: "auto" });
  };


  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (rounds.length === 1 || drafts.length === 1) jump(loopRef.current);
  }, [rounds.length, drafts.length]);

  const set = (patch: Partial<LoopBrief>) => {
    setBrief((b) => ({ ...b, ...patch }));
    reset();
  };
  const reset = () => {
    setRounds([]);
    setDrafts([]);
    setOutputs([]);
    setConversationId(undefined);
    setExtras({});
    setError(null);
  };

  const done = rounds.length >= brief.rounds;
  const spent = outputs.reduce((a, o) => a + o.costUsdc, 0);
  const mode = config?.mode ?? "mock";
  // Your own product, with no Flashpoint wallet: Claude writes and you pick. No scores, because nobody has been asked.
  const drafting = mode === "mock" && !isSample(brief);
  const canDraft = config?.claudeMode === "live";
  const ready = !!brief.product.trim() && !!brief.audience.trim();
  const maxRounds = mode === "live" ? 6 : SAMPLE.rounds;

  async function writeAds(kept?: Draft) {
    setBusy("Writing");
    setError(null);
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief, round: kept ? drafts.length + 1 : 1, kept }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setDrafts((d) => (kept ? [...d, body as DraftRound] : [body as DraftRound]));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function nextRound(history: RoundResult[], conv?: string): Promise<{ history: RoundResult[]; conv?: string } | null> {
    setBusy(`Round ${history.length + 1}`);
    setError(null);
    try {
      const res = await fetch("/api/round", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief, history, conversationId: conv }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      const out = body as RoundOutput;
      const h = [...history, out.result];
      setRounds(h);
      setOutputs((o) => [...o, out]);
      setConversationId(out.conversationId);
      return { history: h, conv: out.conversationId };
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function runAll() {
    let state: { history: RoundResult[]; conv?: string } | null = { history: rounds, conv: conversationId };
    if (done) {
      reset();
      state = { history: [] };
    }
    while (state && state.history.length < brief.rounds) state = await nextRound(state.history, state.conv);
  }

  async function extra(kind: "real" | "ads") {
    setBusy(kind);
    setError(null);
    try {
      const res = await fetch(`/api/extra/${kind}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief, history: rounds, conversationId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setExtras((x) => ({ ...x, [kind]: body as Extra }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const last = rounds.at(-1);
  const winner = last?.ads.find((a) => a.id === last.winnerId);

  return (
    <main>
      <nav className="kit-bar" ref={barRef}>
        <div className="kit-brand">
          <FlashpointMark />
          Ad Creative Loop
        </div>
        <ol className="kit-jump" aria-label="Jump to a section">
          <li>
            <button onClick={() => jump(briefRef.current)}>Brief</button>
          </li>
          <li className={rounds.length || drafts.length ? "done" : ""}>
            <button onClick={() => jump(loopRef.current)}>{drafting ? "Ads" : "Rounds"}</button>
          </li>
          {!drafting && (
            <li className={done ? "done" : ""}>
              <button onClick={() => jump(nextRef.current)} disabled={!done || !winner}>
                Winner
              </button>
            </li>
          )}
        </ol>
        <span className={`kit-mode${mode === "live" ? " live" : ""}`}>
          {mode === "live" ? (
            `Live, cap ${config?.loopCap} USDC`
          ) : drafting ? (
            canDraft ? "Your product, Claude key" : "Needs a Claude key"
          ) : (
            <>
              Demo<span className="kit-long">: made-up data</span>, no spend
            </>
          )}
        </span>
      </nav>

      <header className="card hero">
        <div>
          <h1>Ad Creative Loop</h1>
          <p className="tagline">Write ads, find out what holds people back, fix it, and go again.</p>
        </div>
        <div className="header-actions">
          {drafting ? (
            <button onClick={() => writeAds()} disabled={!!busy || !canDraft || !ready}>
              {busy ? "Writing..." : drafts.length ? "Start over" : "Write my ads"}
            </button>
          ) : (
            <button onClick={runAll} disabled={!!busy || !ready}>
              {busy?.startsWith("Round") ? `${busy}...` : done ? "Run it again" : rounds.length ? "Finish the loop" : "Run the whole loop"}
            </button>
          )}
        </div>
      </header>

      <section className="card" ref={briefRef}>
        <h2>The brief</h2>
        <div className="chips">
          <button className={`chip${isSample(brief) ? " active" : ""}`} disabled={!!busy} onClick={() => set(SAMPLE)}>
            Demo: Northpine
          </button>
          <button className={`chip${isSample(brief) ? "" : " active"}`} disabled={!!busy} onClick={() => isSample(brief) && set(BLANK)}>
            Your product
          </button>
        </div>
        <div className="grid tight brief-row">
          <label>
            Brand
            <input value={brief.brand} placeholder="Your brand" onChange={(e) => set({ brand: e.target.value })} />
          </label>
          <label>
            Goal
            <input value={brief.goal} placeholder="e.g. Click to start a free trial" onChange={(e) => set({ goal: e.target.value })} />
          </label>
        </div>
        <label>
          What you&apos;re advertising
          <textarea rows={2} value={brief.product} placeholder="What it is, the price, and anything an ad could mention" onChange={(e) => set({ product: e.target.value })} />
        </label>
        <label>
          Who should see it?
          <textarea rows={2} value={brief.audience} placeholder="e.g. US parents of kids under 10 who cook at home" onChange={(e) => set({ audience: e.target.value })} />
        </label>
        <label>
          Rules for the writer
          <input value={brief.rules ?? ""} placeholder="Tone, words to avoid, claims you can't make" onChange={(e) => set({ rules: e.target.value })} />
        </label>
        <div className="row brief-row">
          {!drafting && (
            <label className="inline">
              Rounds
              <input type="number" min={1} max={maxRounds} value={brief.rounds} onChange={(e) => set({ rounds: Math.max(1, Math.min(maxRounds, Number(e.target.value) || 3)) })} />
            </label>
          )}
          <label className="inline">
            Ads per round
            <input type="number" min={2} max={6} value={brief.perRound} onChange={(e) => set({ perRound: Math.max(2, Math.min(6, Number(e.target.value) || 4)) })} />
          </label>
        </div>
      </section>

      {drafting && (
        <section className="card" ref={loopRef}>
          <h2>Your ads</h2>
          {error && <p className="error">{error}</p>}
          {config && !canDraft && (
            <p className="hint">
              The demo only knows Northpine. To write ads for your own product, run this app on your computer with a Claude key. The{" "}
              <a href="https://github.com/flashpoint-ai/ad-creative-loop#run-it-on-your-computer">README</a> shows how.
            </p>
          )}
          {canDraft && !drafts.length && <p className="hint">{busy ? "Writing. This takes up to a minute." : ready ? "Claude writes the first round. You keep the one you like." : "Fill in what you're advertising and who should see it."}</p>}
          {canDraft && drafts.length > 0 && busy && <p className="hint">Writing round {drafts.length + 1}...</p>}
          <DraftsView rounds={drafts} busy={!!busy} onKeep={writeAds} />
        </section>
      )}

      {!drafting && (
      <section className="card" ref={loopRef}>
        <div className="step-head">
          <h2>The loop</h2>
          {!done && (
            <button className="ghost small" disabled={!!busy} onClick={() => nextRound(rounds, conversationId)}>
              {rounds.length ? `Run round ${rounds.length + 1} only` : "Run round 1 only"}
            </button>
          )}
        </div>
        <div className="round-steps">
          {ROUND_STEPS.map((s, i) => (
            <span key={i}>
              {i + 1}. {s.label} <code className="tool">{s.tool}</code>
            </span>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        {busy?.startsWith("Round") && <p className="hint">{busy}: writing, testing and scoring...</p>}

        {rounds.length > 0 && (
          <div className="feed">
            <div className="climb-wrap">
              <div>
                <p className="eyebrow">Would click, best ad per round</p>
                <ClimbChart rounds={rounds} total={brief.rounds} />
              </div>
              <div>
                <p className="eyebrow">How the winner got here</p>
                <Lineage rounds={rounds} />
              </div>
            </div>
          </div>
        )}

        {rounds.map((r, i) => (
          <div className="feed" key={r.round}>
            <RoundView r={r} />
            <details>
              <summary>Agent calls and briefs{outputs[i]?.mode === "live" ? `, ${outputs[i].costUsdc.toFixed(2)} USDC` : ""}</summary>
              {outputs[i]?.calls.map((c, j) => (
                <details key={j}>
                  <summary>
                    {c.step} <code className="tool">{c.tool}</code>
                  </summary>
                  <pre>{c.text}</pre>
                  <pre className="brief">{c.brief}</pre>
                </details>
              ))}
            </details>
          </div>
        ))}
      </section>
      )}

      {!drafting && done && winner && (
        <section className="card" ref={nextRef}>
          <h2>Before you spend on ads</h2>
          <div className="recap">
            <div className="step-head">
              <p className="eyebrow">The winner after {rounds.length} rounds</p>
              <button
                className="ghost small"
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify({ brand: brief.brand, goal: brief.goal, winner, rounds }, null, 2));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <p>
              <strong>{winner.headline}</strong> {winner.body}
            </p>
          </div>
          <p className="hint star">Useful? <a href="https://github.com/flashpoint-ai/ad-creative-loop">Star it on GitHub</a> to find it later.</p>
          <ol className="steps">
            {(
              [
                { kind: "real", title: "Confirm with real people", tool: "tool_survey", pill: "Quote only", help: "Real people from your audience take the last ad test, so you're not betting on synthetic answers." },
                { kind: "ads", title: "Plan a real ad test of the top 2", tool: "chat", pill: "Plan only", help: "A small Meta test measures what people actually click, per dollar." },
              ] as const
            ).map((s) => {
              const x = extras[s.kind];
              return (
                <li key={s.kind} className={x ? "done" : ""}>
                  <div className="step-head">
                    <div>
                      <div className="step-title">
                        <strong>{s.title}</strong>
                        <span className="pill pill-safe">{s.pill}</span>
                        <span className="pill">Optional</span>
                        <code className="tool">{s.tool}</code>
                      </div>
                      <p className="step-help">{s.help}</p>
                    </div>
                    <button className="ghost" disabled={!!busy} onClick={() => extra(s.kind)}>
                      {busy === s.kind ? "Working..." : x ? "Run again" : s.kind === "real" ? "Get quote" : "Plan test"}
                    </button>
                  </div>
                  {x && <pre>{x.text}</pre>}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="card closing">
        <footer>
          Built on the <a href="https://docs.flashpoint.ai">Flashpoint MCP</a>. The Northpine demo uses made-up data and makes no calls.
          {mode === "live" && ` Spent so far: ${spent.toFixed(2)} USDC.`} Live mode never launches ads, confirms a quote or recruits real people for you.
          <Credits repo="ad-creative-loop" />
        </footer>
      </section>
    </main>
  );
}
