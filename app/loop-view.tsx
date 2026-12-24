"use client";

import type { Ad, RoundResult } from "@/lib/loop";

/** Best would-click per round, with the control's score marked, so you can see the climb. */
export function ClimbChart({ rounds, total }: { rounds: RoundResult[]; total: number }) {
  const W = 520;
  const H = 220;
  const pad = { l: 40, r: 20, t: 20, b: 36 };
  const inset = 44; // keep the first and last points off the edges
  const n = Math.max(total, rounds.length, 2);
  const x = (r: number) => pad.l + inset + ((r - 1) / (n - 1)) * (W - pad.l - pad.r - 2 * inset);
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const best = rounds.map((r) => ({ round: r.round, v: Math.max(...r.scores.map((s) => s.wouldClick)) }));
  const controls = rounds
    .map((r) => {
      const c = r.ads.find((a) => a.isControl);
      return c ? { round: r.round, v: r.scores.find((s) => s.id === c.id)?.wouldClick ?? 0 } : null;
    })
    .filter((c): c is { round: number; v: number } => !!c);

  return (
    <figure className="chart climb">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Best would-click by round: ${best.map((b) => `${b.v}%`).join(", ")}`}>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="axis">
              {v}%
            </text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => (
          <text key={i} x={x(i + 1)} y={H - 12} textAnchor="middle" className="axis">
            Round {i + 1}
          </text>
        ))}
        <polyline fill="none" className="best" strokeWidth={3} points={best.map((b) => `${x(b.round)},${y(b.v)}`).join(" ")} />
        {controls.map((c) => (
          <g key={c.round}>
            <line x1={x(c.round)} x2={x(c.round)} y1={y(c.v)} y2={y(best.find((b) => b.round === c.round)!.v)} className="control" strokeDasharray="3 3" />
            <circle cx={x(c.round)} cy={y(c.v)} r={5} fill="#fff" className="control" strokeWidth={1.5} />
          </g>
        ))}
        {best.map((b) => (
          <g key={b.round}>
            <circle cx={x(b.round)} cy={y(b.v)} r={6} className="best-dot" />
            <text x={x(b.round)} y={y(b.v) - 12} textAnchor="middle" className="axis strong">
              {b.v}%
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="legend">
        <span>
          <span className="dot accent" /> Best ad that round
        </span>
        <span>
          <span className="dot hollow" /> Last round&apos;s winner, re-tested
        </span>
      </figcaption>
    </figure>
  );
}

function AdCard({ ad, score, winner, top }: { ad: Ad; score?: { wouldClick: number; appeal: number; firstChoice: number }; winner: boolean; top: number }) {
  return (
    <div className={`ad-card${winner ? " winner" : ""}`}>
      <div className="ad-meta">
        <code className="tool">{ad.id}</code>
        {ad.isControl && <span className="pill">Control</span>}
        {winner && <span className="pill pill-done">Winner</span>}
        {ad.angle && !ad.isControl && <span className="muted">{ad.angle}</span>}
      </div>
      <div className="ad-copy">
        <strong>{ad.headline}</strong>
        <span>{ad.body}</span>
      </div>
      {score && (
        <div className={`bar-row compact${score.wouldClick === top ? " top" : ""}`}>
          <span className="bar-label">Would click</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${score.wouldClick}%` }} />
          </span>
          <span className="bar-value">{score.wouldClick}%</span>
        </div>
      )}
    </div>
  );
}

export function RoundView({ r }: { r: RoundResult }) {
  const ranked = [...r.scores].sort((a, b) => b.wouldClick - a.wouldClick);
  const top = ranked[0]?.wouldClick ?? 0;
  const byId = new Map(r.ads.map((a) => [a.id, a]));
  const control = r.ads.find((a) => a.isControl);
  const controlScore = control ? r.scores.find((s) => s.id === control.id)?.wouldClick : undefined;

  return (
    <div className="round">
      <div className="feed-head">
        <div>
          <p className="eyebrow">Round {r.round}</p>
          <div className="summary">{r.why}</div>
          {control && controlScore !== undefined && (
            <div className="muted">
              {r.beatControl ? `A new ad beat last round's winner by ${top - controlScore} points.` : "No new ad beat last round's winner. It stays in front."}
            </div>
          )}
        </div>
        <span className={`pill ${r.source === "synthetic" ? "pill-warn" : "pill-safe"}`}>
          {r.source === "synthetic" ? `Early read: ${r.n} synthetic people` : `${r.n} real people`}
        </span>
      </div>
      <div className="ad-grid">
        {ranked.map((s) => (
          <AdCard key={s.id} ad={byId.get(s.id)!} score={s} winner={s.id === r.winnerId} top={top} />
        ))}
      </div>
      <div className="why-grid">
        {r.likes.length > 0 && (
          <div>
            <div className="why-label">What people liked about the winner</div>
            <ul className="drivers">
              {r.likes.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        {r.objections.length > 0 && (
          <div>
            <div className="why-label">What held them back (fed into the next round)</div>
            <ul className="drivers against">
              {r.objections.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {r.quotes.length > 0 && (
        <ul className="themes quotes">
          {r.quotes.map((q) => (
            <li key={q.adId + q.tone} className={q.tone === "positive" ? "theme-positive" : "theme-negative"}>
              <span className="muted">{q.adId}</span>
              <blockquote>“{q.quote}”</blockquote>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** How the winning ad got here: each round's winner, oldest first. */
export function Lineage({ rounds }: { rounds: RoundResult[] }) {
  return (
    <ol className="lineage">
      {rounds.map((r, i) => {
        const w = r.ads.find((a) => a.id === r.winnerId)!;
        const s = r.scores.find((x) => x.id === w.id)!;
        return (
          <li key={r.round}>
            <span className="muted">
              Round {r.round}, {s.wouldClick}% would click
            </span>
            <strong>{w.headline}</strong>
            <span>{w.body}</span>
            {r.objections[0] && <span className="muted">{i === rounds.length - 1 ? "Still open" : "Next fix"}: {r.objections[0]}</span>}
          </li>
        );
      })}
    </ol>
  );
}
