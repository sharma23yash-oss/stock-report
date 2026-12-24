# Stock report

A static web tool for Indian shares. Type an NSE stock, choose **intraday, swing, short term or long term**, and it builds a rule-based report from a four-volume trading and investing playbook: must-pass gates, kill-lists, scorecards, a trade or investment plan, indicators, candlestick patterns, risks and sources.

What each report covers:

| Goal | Gates | Killers | Indicator toolkit | Candle patterns | Also |
| --- | --- | --- | --- | --- | --- |
| Long term (Volume 1) | 14 (10 for banks/NBFCs) | 8 forensic | 43 tools: Volume 1's 12 + the Long-Term Playbook catalogue | 11 weekly cycle-turn patterns | 100-point scorecard, expected return, Playbook A, one-page checklist, screens 8.1 and 8.2, custom ratios |
| Short term (Volume 2) | 12 | 9 result-season | 39 positional tools | 26 multi-week patterns | Quarterly results engine, Playbooks B and C, one-page checklist |
| Swing (Volume 3) | 11 | 10 | 66 swing tools | 35 swing patterns | 0–10 master scorecard, handbook 100-point score, Playbook D plan, ten golden rules, one-page checklist |
| Intraday (Volume 4) | 10 | 12 (+ F&O ban) | 17 intraday tools | 12 trap and breakout patterns | In-play overlays, pre-open long/short scorecards, sizing table, one-page checklist |

From the handbook and the playbooks, each report also has:

- **All goals:** chart patterns (double top and bottom, head and shoulders, triangles, wedges, rectangles, flags, cup and handle) with Fibonacci levels, return and risk measures against the Nifty, position and loss-recovery limits, common mistakes, behavioural biases and a decision journal.
- **Long and short term:** extra ratios, peer comparison, sector measures, twenty accounting red flags with the Beneish M-score, macro setting and the 100-question checklist.
- **Long term:** intrinsic value (DCF with bear, base and bull cases, reverse DCF, dividend discount, residual income, Graham number, justified multiples, sum of the parts) and the long-term chart framework.

Several of the 100 questions are the reader's own judgement, so the report leaves them open. Anything the research cannot find is shown as unchecked.

All 84 patterns of the candlestick encyclopedia are scanned. Five intraday tools need live data an end-of-day feed cannot give (session VWAP, trade volume index, projected volume at time, projected aggregate volume, Angel One's Trend Tracker); the report lists them as such. The market-wide advance/decline line and open interest come from the research step.

## Try it

Live test version: **https://stock-report-silk.vercel.app**

1. Open **Setup** and paste a free [Alpha Vantage key](https://www.alphavantage.co/support/#api-key). The free key allows 25 requests a day; one report uses 2–3.
2. Pick how the research is done:
   - **Copy and paste with your Claude account** (free): the page shows a prompt; paste it into a new Claude chat with web search on, then paste Claude's answer back.
   - **Automatic with your Anthropic API key**: the page runs Claude with web search for you; usage is billed to your own Anthropic account.
3. Type a stock (RELIANCE, TCS, HDFCBANK…), choose the goal and press **Generate**.

## How it works

| File | What it does |
| --- | --- |
| `index.html` | Page layout and styles (Swiss timetable look, light and dark) |
| `ind.js` | Indicator maths: RSI, MACD, ADX/DMI, SuperTrend, Bollinger/Keltner, Ichimoku, OBV, CMF, MFI, KST, Coppock, anchored VWAP, volume profile, pivots and CPR, and more |
| `pat.js` | Candlestick scanner following the pattern encyclopedia's numbering and star ratings, with confirmation status and entry/stop/target notes |
| `frame.js` | The playbook: technical snapshot, gates, kill-lists, scorecards, playbooks, trade plans and verdicts for each goal |
| `tools.js` | Every indicator each volume lists, numbered as in the Indicators Encyclopedia, with the encyclopedia's buy / hold / sell rule |
| `more.js` | Chart patterns, risk measures, valuation, peers, forensics, macro, the 100-question checklist and discipline sections |
| `goals.js` | What each report checks (shown before a run) |
| `schema.js` | The JSON fields asked of Claude for each goal |
| `shim.js` | Connects the page to Alpha Vantage, Claude research and file downloads |
| `app.js` | Inputs, data fetching, caching, history and report rendering |

- **Prices**: Alpha Vantage BSE end-of-day series (100 daily bars plus full weekly adjusted history; NIFTYBEES stands in for the Nifty 50). Bonus and split steps are detected from the adjusted close and removed. Data is cached in the browser for 6 hours.
- **Research**: Claude with web search returns one JSON block with fundamentals, shareholding, results, events and news. Every gate that depends on it shows "—" when a figure cannot be found.
- **Approximations**: the 200-DMA uses the 40-week average; volume ratios use BSE volume. Intraday levels are for the next session, not live.

## Privacy

Keys are stored only in your browser (localStorage) and are sent only to `alphavantage.co` and `api.anthropic.com`, straight from the browser. The site is static files with no server of its own, and its Content-Security-Policy allows connections to those two hosts only. Press **Clear keys** on a shared computer.

## Not investment advice

An educational tool. Publishing buy, sell or hold calls to others in India needs SEBI research-analyst registration. Check every figure against company filings before acting.

## Created by

**YASH GROWTH LABS** · [LinkedIn](https://www.linkedin.com/in/yaashify) · [YouTube](https://youtube.com/@yashifyfinance)
