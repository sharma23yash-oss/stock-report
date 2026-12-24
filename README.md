# Stock report

A static web tool for Indian shares. Type an NSE stock, choose **intraday, swing, short term or long term**, and it builds a rule-based report from a four-volume trading and investing playbook: must-pass gates, kill-lists, scorecards, a trade or investment plan, indicators, candlestick patterns, risks and sources.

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
