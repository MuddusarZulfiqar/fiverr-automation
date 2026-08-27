# Fiverr Growth Copilot

A local AI dashboard that helps you optimize your Fiverr gigs without touching your Fiverr account programmatically. You paste in your gig content and weekly stats (copied from your own Fiverr Seller Dashboard); Claude analyzes it and gives prioritized suggestions for SEO, pricing, Success Score, and buyer replies.

**Why manual data entry instead of a scraper/bot:** Fiverr's Terms of Service prohibit bots, scraping, and automated account actions (including auto-sending buyer messages). This tool never logs into Fiverr or sends anything on your behalf — you stay in full control of your account, and all it does is analyze what you paste in and draft replies for you to review and send yourself.

## Setup

```bash
npm install
cp .env.example .env   # add your ANTHROPIC_API_KEY (required)
npm run dev
```

Open http://localhost:3000

To also generate gig thumbnail images with AI, add `OPENAI_API_KEY` to `.env` (optional — Claude alone can't generate images, only critique them and write creative briefs; actual image generation is powered by OpenAI's `gpt-image-2`).

## Weekly workflow

1. **Add your gigs** (`/gigs/new`) — paste title, description, tags, pricing, and target keywords. CSV import is supported for adding several gigs at once. Tags are validated against Fiverr's real limit (max 5, 20 characters each) as you type.
2. **Once a week**, open each gig and log a stats snapshot (impressions, clicks, orders, response time, rating, completion rate, and keyword search positions — all visible on your own Fiverr Analytics tab). Takes about 2 minutes per gig.
3. **Upload or generate a gig image** on each gig's page — upload your current Fiverr thumbnail so Claude can critique it directly (vision-based), or generate a new one with AI if `OPENAI_API_KEY` is set. "Regenerate Image Brief" gives you a fresh, specific creative direction brief anytime.
4. **Run "Analyze this gig"** for SEO/pricing/image suggestions, **"Analyze my Success Score"** on the Success Score page for what's dragging your metrics down, and **"Generate this week's digest"** on the dashboard for a combined prioritized to-do list. All reports have a "Copy" button to grab the raw Markdown.
5. **Message Draft Assistant** — paste a buyer's message, get a suggested reply, copy it into Fiverr and send it yourself.

## Tech

Node.js + Express + EJS, SQLite (via `better-sqlite3`) for local storage, the Anthropic SDK (`claude-opus-5`, with vision + streaming) for all analysis/writing, and the OpenAI SDK (`gpt-image-2`, optional) purely for thumbnail image generation. No credentials to Fiverr are stored anywhere in this app.
