// Canned answers shaped like Flashpoint's agent replies, used when
// FLASHPOINT_MODE=mock. No wallet, no network, no spend.
// Every name and number here is made up.

type MockResult = { text: string; data?: Record<string, unknown>; conversationId?: string; surveyId?: string };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeId = (prefix: string) => `${prefix}_demo_${Math.random().toString(36).slice(2, 10)}`;

// Current panel actions (flashpoint.ai/llms.txt, Dec 2026). The old names
// create, run and create_and_run were renamed, so demo mode rejects them too.
export const PANEL_ACTIONS = ["synth_create", "synth_run", "synth_create_and_run", "recruit"];

export function checkPanelArgs(args: Record<string, unknown>) {
  const action = String(args.action ?? "");
  if (!PANEL_ACTIONS.includes(action)) {
    throw new Error(`panel: unknown action "${action}". Use one of ${PANEL_ACTIONS.join(", ")}.`);
  }
  if (action.startsWith("synth_create")) {
    for (const key of ["name", "num_respondents", "research_objective"]) {
      if (args[key] === undefined || args[key] === "") throw new Error(`panel ${action}: missing ${key}`);
    }
  }
}

export async function mockCallTool(name: string, args: Record<string, unknown>): Promise<MockResult> {
  if (name === "panel") checkPanelArgs(args);
  await delay(Number(process.env.MOCK_DELAY_MS ?? 700));
  const brief = String(args.brief ?? args.research_objective ?? "");
  const round = Number(`${brief} ${args.name ?? ""}`.match(/[Rr]ound (\d+)/)?.[1] ?? 1);

  if (name === "chat" && brief.startsWith("Round")) return { conversationId: fakeId("irm"), text: write(round, Number(brief.match(/Write (\d+)/)?.[1] ?? 4)) };
  if (name === "chat") return { conversationId: fakeId("irm"), text: ADS_PLAN };
  if (name === "panel") {
    const size = Number(args.size ?? args.num_respondents ?? 150);
    return {
      text: `Synthetic panel created (panel_id: syn_demo_0${round}): ${size} personas matching the audience, 58% buy coffee out 5+ times a week. Fit score vs target population: 0.85.\nRan ${size} personas through survey ${String(args.survey_id ?? "srv_demo")}. ${size} completes, tagged source=synthetic. No real people were contacted.`,
    };
  }
  if (name !== "tool_survey") return { text: `(mock) ${name} called.` };

  const conversationId = (args.conversation_id as string) || fakeId("conv");
  const surveyId = (args.survey_id as string) || `srv_demo_r${round}`;
  if (brief.startsWith("Ad test")) {
    const n = (brief.match(/^Ad R\d-[A-Z]/gm) ?? []).length;
    return {
      conversationId,
      surveyId,
      text: `Draft ready: "Northpine ad test, round ${round}" (${n * 3 + 3} questions, about 3 minutes). Each ad is rated on its own in random order, then all ${n} are compared. Nothing has been sent.\nsurveycheck: passed. Publish readiness: ready (draft, not published).\nsurvey_id: ${surveyId}`,
    };
  }
  if (brief.startsWith("Analyze the ad test")) return { conversationId, surveyId, text: score(round, brief) };
  if (brief.startsWith("Before we spend")) return { conversationId, surveyId, text: REAL };
  return { conversationId, surveyId, text: "(mock) Done." };
}

// Ads the "writer" returns each round. Each round fixes what held people back last time.
const DRAFTS: Record<number, { headline: string; body: string; angle: string }[]> = {
  1: [
    { headline: "Cold brew that's ready when you are", body: "Fresh bottles at your door every two weeks.", angle: "convenience" },
    { headline: "Skip the $6 coffee line", body: "Cafe-quality cold brew for $2.50 a bottle, delivered.", angle: "price" },
    { headline: "Small-batch, never bitter", body: "Slow-steeped for 18 hours. Smooth from the first sip.", angle: "quality" },
    { headline: "Your mornings, sorted", body: "One less stop on the way to work.", angle: "routine" },
  ],
  2: [
    { headline: "Skip the $6 line. Pause anytime.", body: "Cafe-quality cold brew for $2.50 a bottle. No contract.", angle: "price + no lock-in" },
    { headline: "Cafe-quality for $2.50 a bottle", body: "Delivered free. Skip or cancel in one tap.", angle: "price + easy cancel" },
    { headline: "Try 4 bottles for $5", body: "Cafe-quality cold brew, delivered. Keep going only if you love it.", angle: "low-risk trial" },
  ],
  3: [
    { headline: "$2.50 cold brew, shipped free", body: "Skip or cancel in one tap. No contract.", angle: "lead with shipping" },
    { headline: "Smooth, never bitter. $2.50 a bottle.", body: "Delivered free. Skip or cancel in one tap.", angle: "taste + price" },
    { headline: "Your cafe order for less than half", body: "$2.50 a bottle, delivered, pause anytime.", angle: "savings framing" },
  ],
};

function write(round: number, count: number): string {
  const ads = (DRAFTS[round] ?? DRAFTS[3]).slice(0, count);
  const intro =
    round === 1
      ? `Here are ${ads.length} ads, each trying a different angle.`
      : `Here are ${ads.length} new ads built from last round's winner. Each one tries a different fix for what held people back.`;
  return `${intro}\n\n${ads.map((a, i) => `${i + 1}. "${a.headline}" ${a.body} (${a.angle})`).join("\n")}\n\n\`\`\`json\n${JSON.stringify({ ads }, null, 2)}\n\`\`\``;
}

// Would-click % per ad id. The control keeps roughly its old score.
const CLICK: Record<string, number> = {
  "R1-A": 31, "R1-B": 42, "R1-C": 36, "R1-D": 24,
  "R2-B": 46, "R2-C": 51, "R2-D": 39,
  "R3-B": 53, "R3-C": 58, "R3-D": 47,
};

const NOTES: Record<number, { why: string; likes: string[]; objections: string[]; win: string; lose: string }> = {
  1: {
    why: "The price angle wins: 42% would click, 6 points ahead of the quality ad.",
    likes: ["the $6 vs $2.50 comparison is instantly clear", "\"delivered\" sounds easy"],
    objections: ["a subscription feels like a trap", "not sure it really tastes cafe quality"],
    win: "I spend $6 a day on this. $2.50 gets my attention.",
    lose: "Your mornings, sorted? That could be an ad for anything.",
  },
  2: {
    why: "Adding \"skip or cancel in one tap\" to the price ad lifts would-click from 41% to 51% and beats the control by 10 points.",
    likes: ["price and easy cancel in one line", "\"delivered free\""],
    objections: ["still not sure how it tastes", "is shipping really free every time?"],
    win: "Cheap, free delivery and I can cancel. That's everything I'd ask.",
    lose: "Four bottles for five dollars sounds like a catch is coming.",
  },
  3: {
    why: "Leading with taste (\"smooth, never bitter\") answers the last big doubt: 58% would click, 8 points over the control.",
    likes: ["taste, price and easy cancel all in one ad", "short and plain"],
    objections: ["some still want to know the caffeine content"],
    win: "Smooth and not bitter is exactly what I want from cold brew, and it's cheap.",
    lose: "Less than half of what? It made me do math. I just want the price.",
  },
};

function score(round: number, brief: string): string {
  const ids = [...brief.matchAll(/^Ad (R\d-[A-Z])/gm)].map((m) => m[1]);
  const clicks = ids.map((id, i) => {
    const isControl = i === 0 && round > 1;
    const base = CLICK[id] ?? 30;
    return { id, wouldClick: isControl ? base - 1 : base };
  });
  const total = clicks.reduce((a, c) => a + c.wouldClick, 0);
  const scores = clicks.map((c) => ({ ...c, appeal: Math.min(95, c.wouldClick + 13), firstChoice: Math.round((c.wouldClick / total) * 100) }));
  const best = [...scores].sort((a, b) => b.wouldClick - a.wouldClick)[0];
  const worst = [...scores].sort((a, b) => a.wouldClick - b.wouldClick)[0];
  const n = NOTES[round] ?? NOTES[3];
  const json = {
    winnerId: best.id,
    why: n.why,
    scores,
    likes: n.likes,
    objections: n.objections,
    quotes: [
      { adId: best.id, tone: "positive", quote: n.win },
      { adId: worst.id, tone: "negative", quote: n.lose },
    ],
  };
  return `Round ${round} results (150 synthetic respondents).\n\nWinner: ${best.id}. ${n.why}\n\nWhat held people back: ${n.objections.join("; ")}.\n\n\`\`\`json\n${JSON.stringify(json, null, 2)}\n\`\`\``;
}

const REAL = `Quote for 100 real respondents matching the audience, same ad test:

- Panel: Prolific (good fit for 24 to 45, frequent coffee buyers)
- Feasibility: high. Estimated field time: 1 day
- Estimated cost: $290 (incentives plus panel fee)

This is a quote only. Nothing has been confirmed or charged.`;

const ADS_PLAN = `Meta ad test plan (plan only, nothing launched):

- Two ads, one ad set each, same audience: US adults 24 to 45 interested in coffee, in 3 test cities
- Budget: $300 total ($150 per ad) over 5 days
- Measure: cost per subscription-page click, and click-to-start rate
- Read: call a winner if one ad's cost per click is at least 20% lower with 100+ clicks each

Nothing has been launched, published or spent.`;
