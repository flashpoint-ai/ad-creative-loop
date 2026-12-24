// A made-up brand for the demo. Nothing here is a real company or campaign.
// Swap in your own product, audience and goal.

export type LoopBrief = {
  brand: string;
  /** What you're advertising, in a sentence or two. */
  product: string;
  audience: string;
  /** What a good ad gets people to do. */
  goal: string;
  /** Tone, claims to avoid, words you must use. */
  rules?: string;
  /** How many rounds to run. */
  rounds: number;
  /** Ads tested per round, including last round's winner. */
  perRound: number;
};

export const SAMPLE: LoopBrief = {
  brand: "Northpine (a made-up cold brew subscription)",
  product: "Small-batch cold brew in 12 oz bottles, delivered every two weeks. $2.50 a bottle, free shipping, pause or cancel anytime.",
  audience: "US adults 24 to 45 who buy coffee out at least 3 times a week",
  goal: "Click to start a subscription",
  rules: "Friendly and plain. No health claims. No claims about competitors by name.",
  rounds: 3,
  perRound: 4,
};

/** True for the made-up brand above. The demo's ads and answers only fit this brand, so any other brief needs a key. */
export const isSample = (b: LoopBrief) => (["brand", "product", "audience", "goal", "rules"] as const).every((k) => (b[k] ?? "") === (SAMPLE[k] ?? ""));
