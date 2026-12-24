# Ad Creative Loop

**Write ads, find out what holds people back, fix it, and go again.**

![Demo with made-up data: run the loop and watch the best ad climb from 42% to 58%](docs/demo.gif)

**[Try the live demo](https://ad-creative-loop.vercel.app)** (made-up data, no keys, no spend)

## The problem

You can get twenty ads out of an AI in a minute. You still don't know which one works, so you pick the one you like, or you pay an ad platform to find out. When an ad loses, you see a low click rate, not the reason.

## A better way

Your weak ads lose before you pay to run them. You know what stopped people, in their words, and the next version answers it. You go into the campaign with an ad that beat every one before it.

## How Ad Creative Loop gets you there

1. **Write.** Claude writes a few ads for your product, each from a different angle, and names the likeliest objection to each.
2. **Test.** People who match your audience say which they'd click, and why not. AI personas go first, as a dry run. You approve a price before any real person is asked.
3. **Fix and repeat.** The next round answers what held people back. The last winner stays in the test, so you can see whether the new ads beat it.

## Example output

**This is the demo, with made-up data.** Northpine isn't a real brand, and no real people were asked.

| Round | Best ad | Would click | What held people back |
| --- | --- | --- | --- |
| 1 | "Skip the $6 coffee line" | 42% | A subscription feels like a trap |
| 2 | "Cafe-quality for $2.50 a bottle", skip or cancel in one tap | 51% | Not sure how it tastes |
| 3 | "Smooth, never bitter. $2.50 a bottle." | 58% | Some want the caffeine content |

![Demo: a chart climbing from 42% to 58% over three rounds, next to each round's winning ad](docs/screenshot.png)

## Next steps

### What works now, and what needs a key

| | What you get | What you need |
| --- | --- | --- |
| **Now** | A demo with a made-up cold brew brand, three rounds, start to finish | Nothing |
| **Paste one key** | Ads for your own product, the likely objection to each, rewrites of the one you keep, and an ad test ready to run. No scores and no winner, because nobody has been asked yet | A [Claude API key](https://platform.claude.com) |
| **Ask people** | Which ad people would click, why, and the next round built from it | A [Flashpoint](https://docs.flashpoint.ai) wallet with a little USDC, and `FLASHPOINT_MODE=live`. About 1.61 USDC a round. Real people cost extra, at a price you approve first |

### Run it on your computer

You need Node.js 20 or newer.

```bash
git clone https://github.com/flashpoint-ai/ad-creative-loop.git
cd ad-creative-loop
npm install
npm run dev       # the web app at http://localhost:3000
```

### Where to put your key

The demo needs no key. To write ads for your own product:

1. Get a [Claude API key](https://platform.claude.com).
2. Copy `.env.example` to `.env.local`.
3. Paste the key after `ANTHROPIC_API_KEY=`.
4. Restart `npm run dev` and click **Your product**.

`.env.local` stays on your computer. Git ignores it. On a public URL like Vercel, a key does nothing until you also set `CLAUDE_MODE=live`, because anyone with the link could use it.

### Or stay in the terminal


```bash
npm run loop                                                # the demo
npm run loop -- --product "..." --audience "..."            # your product (Claude key)
npm run loop -- --keep V1-B                                 # write more from the ad you like
npm test                                                    # no network, no spend
```

### Ask real people

Each round costs about 1.61 USDC in Flashpoint calls. Real people cost extra, at a price you approve first.

<!-- tagline:start (edit docs/tagline.md in flashpoint-ai/mcp-examples) -->
**[Flashpoint MCP](https://docs.flashpoint.ai):** Survey real people from any AI agent, and pay per call in USDC.

```bash
claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp
```
<!-- tagline:end -->

### Deploy in one click

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflashpoint-ai%2Fad-creative-loop&project-name=ad-creative-loop&repository-name=ad-creative-loop)

1. Click **Deploy with Vercel**.
2. Pick a name and click **Deploy**. You don't need to set any variables.
3. Open your new URL and click **Run the whole loop**.

---

## What one round does

| Step | What happens | MCP tool | Live cost (USDC) |
| --- | --- | --- | --- |
| 1. Write | Drafts new ads. Round 1 tries different angles. Later rounds start from the last winner and fix what held people back. | `chat` | 0.01 |
| 2. Design | Builds a short ad test: rate each ad on its own, then pick one. Draft only. | `tool_survey` | 0.50 |
| 3. Early read | AI personas matching your audience take the test in minutes | `panel` | up to 0.60 |
| 4. Score | Would-click, appeal and first choice per ad, what people liked, what held them back, and quotes, as JSON | `tool_survey` | 0.50 |

About **1.61 USDC per round**, so about 4.85 for 3 rounds. Prices are the public per-call prices for wallet agents in [llms.txt](https://flashpoint.ai/llms.txt).

From round 2 on, last round's winner is tested again as a **control**. If no new ad beats it, the app says so and the old winner stays in front. This keeps the loop honest when results are noisy.

The app always picks the winner from the scores itself (`lib/loop.ts`), so the leaderboard and the winner always agree.

## After the last round (optional)

| Step | What happens | MCP tool |
| --- | --- | --- |
| Confirm with real people | Quote to run the last ad test with real people from your audience. Quote only. | `tool_survey` |
| Plan a real ad test | A small Meta test of the top 2 ads, with budget and how to read it. Plan only. | `chat` |

Nothing is launched, published or charged by either step.

## Environment variables

None are needed for the demo. See `.env.example` for the full list.

| Variable | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Writes ads for your own product. Billed to your Claude account. |
| `CLAUDE_MODE` | Optional. `live` turns the key on for a public URL, `off` keeps the demo. |
| `CLAUDE_MODEL`, `CLAUDE_EFFORT` | Optional. Default `claude-opus-5-6` and `medium`. |
| `FLASHPOINT_MODE` | `mock` (default) or `live` |
| `WALLET_PRIVATE_KEY` | Live mode only. A test wallet with a little USDC on Base. |
| `LOOP_MAX_USDC` | The loop stops before any round that would take total spend past this. Default 5. |
| `MAX_USDC_PER_CALL`, `MAX_USDC_PER_SESSION` | Hard caps on the wallet itself. |

## Go live safely

1. Create a fresh wallet just for this app and put a small amount of USDC on Base in it.
2. In Vercel, open **Settings > Environment Variables** and add `FLASHPOINT_MODE` = `live`, `WALLET_PRIVATE_KEY` (mark it sensitive), and the caps.
3. Redeploy. Or put the same values in `.env.local` and use `npm run loop`.

The app signs in with the wallet and pays per call with [x402](https://docs.flashpoint.ai/authentication). It never launches ads, confirms a quote or recruits real people for you: those need your go-ahead inside Flashpoint.

**Protect a live deployment.** Anyone who can open the URL can spend from the wallet up to your caps. Turn on Vercel's Deployment Protection, or keep live mode on your own computer.

## API

| Endpoint | Returns |
| --- | --- |
| `POST /api/draft` | Claude writes ads. Body: `{ brief, round?, kept? }`. Needs a Claude key. |
| `POST /api/round` | Runs one tested round. Body: `{ brief, history, conversationId? }`. Demo brand only, unless Flashpoint is live. |
| `POST /api/extra/real` or `/api/extra/ads` | The optional quote or ad test plan. |
| `GET /api/feed` | The demo's rounds and winner as JSON. |

## Project layout

```
app/
  page.tsx            the one-page UI
  draft-view.tsx      ads Claude wrote for your product
  loop-view.tsx       round leaderboards, the climb chart and the winner's history
  api/round/          runs one round
  api/draft/          Claude writes ads (needs a Claude key)
  api/extra/[kind]/   the optional real-people quote and ad test plan
  api/feed/           demo loop as JSON
lib/
  flashpoint.ts       MCP client: mock mode, or live with wallet sign-in + x402 and spend caps
  claude.ts           Claude API client
  drafts.ts           writing prompts for your product, and the word-limit check
  handoff.ts          turns an ad test into a prompt you can copy
  reply.ts            cleans Flashpoint replies before parsing
  loop.ts             the test prompts, parsing and round logic
  mock.ts             demo answers (made-up data)
data/sample.ts        sample brief
scripts/loop.ts       run the loop in your terminal (npm run loop)
scripts/self-test.ts  runs the whole loop in demo mode (npm test)
```

## Known gaps

- Text ads only for now. Picture ads would need image questions in the test.
- The Flashpoint steps haven't had a live run in this app yet. They use the same clients and argument names that worked in [Concept Check](https://github.com/flashpoint-ai/concept-check) and [Desk to Field](https://github.com/flashpoint-ai/desk-to-field). The `chat` tool's `brief` argument comes from the docs.
- AI personas can answer differently when a question is reworded. Confirm the final ad with real people before you spend on it.

[Open an issue](https://github.com/flashpoint-ai/ad-creative-loop/issues) with an ad that surprised you, or a kind of ad you'd like it to write. If it helps, star the repo so you can find it for your next campaign.

## License

[MIT](LICENSE)

## More examples

This app is one of the [Flashpoint MCP examples](https://github.com/flashpoint-ai/mcp-examples). See that repo for the full list and the guide to using the Flashpoint MCP.
