"use client";

import type { DraftRound, Draft } from "@/lib/drafts";
import { Handoff } from "./handoff";

function DraftCard({ d, kept, busy, onKeep }: { d: Draft; kept?: boolean; busy: boolean; onKeep?: () => void }) {
  return (
    <div className={`ad-card${kept ? " winner" : ""}`}>
      <div className="ad-meta">
        {kept && <span className="pill pill-done">You kept this</span>}
        {d.angle && !kept && <span className="muted">{d.angle}</span>}
        {d.tooLong && <span className="pill pill-warn">Over the word limit</span>}
      </div>
      <div className="ad-copy">
        <strong>{d.headline}</strong>
        <span>{d.body}</span>
      </div>
      <dl className="ad-notes">
        {d.strength && (
          <div>
            <dt>What it has going for it</dt>
            <dd>{d.strength}</dd>
          </div>
        )}
        <div>
          <dt>Likely objection</dt>
          <dd>{d.objection}</dd>
        </div>
      </dl>
      {onKeep && (
        <button className="ghost small" disabled={busy} onClick={onKeep}>
          Keep this, write more
        </button>
      )}
    </div>
  );
}

/** Ads Claude wrote for your product. You pick; nothing here is a score. */
export function DraftsView({ rounds, busy, onKeep }: { rounds: DraftRound[]; busy: boolean; onKeep: (d: Draft) => void }) {
  const last = rounds.at(-1);
  if (!last) return null;
  return (
    <>
      {rounds.map((r) => (
        <div className="draft-round" key={r.round}>
          <p className="eyebrow">Round {r.round}</p>
          <div className="ad-grid">
            {r.kept && <DraftCard d={r.kept} kept busy={busy} />}
            {r.drafts.map((d) => (
              <DraftCard key={d.id} d={d} busy={busy} onKeep={r === last ? () => onKeep(d) : undefined} />
            ))}
          </div>
        </div>
      ))}
      <div className="draft-next">
        <Handoff prompt={last.surveyPrompt} />
      </div>
    </>
  );
}
