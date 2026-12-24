/* Stock report page: inputs, data (Alpha Vantage connector + Claude research), report rendering. */
{
  const I = window.IND, P = window.PAT, F = window.FRAME, FM = F.fmt;
  const $ = id => document.getElementById(id);
  const AV = 'Alpha Vantage MCP Server';
  const NIFTY = 'NIFTYBEES.BSE';
  const isN = x => typeof x === 'number' && isFinite(x);
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const caps = { mcp: null, sample: null, downloads: null };
  const capReady = (async () => {
    if (!window.claude || !window.claude.use) return;
    const [m, s, d] = await Promise.all(['mcp', 'sample', 'downloads'].map(n => window.claude.use(n).catch(() => null)));
    caps.mcp = m; caps.sample = s; caps.downloads = d;
    document.querySelectorAll('.dl').forEach(x => x.hidden = !d);
  })();

  // ------------------------------------------------------------ goal picker & preview
  const GO = ['id', 'sw', 'st', 'lt'];
  let goal = store.get('sr.goal', 'lt');
  const goalsEl = $('goals');
  goalsEl.innerHTML = GO.map(k => {
    const g = F.GOALS[k];
    return `<label class="goal" for="g-${k}"><input type="radio" name="goal" id="g-${k}" value="${k}"${k === goal ? ' checked' : ''}>
      <span class="gn">${esc(g.name)}</span><span class="gh">${esc(g.hold)}</span>
      <span class="gm">${g.gates} gates · ${g.kills} killers · ${esc(g.vol)}</span></label>`;
  }).join('');
  const preview = () => {
    const g = F.GOALS[goal];
    $('pv-title').textContent = 'What the ' + g.name.toLowerCase() + ' report checks';
    $('pv-sub').textContent = g.vol + ' of the series · data used: ' + g.data;
    $('pv-body').innerHTML = g.lists.map(([h, items]) => `<div><h4>${esc(h)}</h4><ol>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`).join('');
    $('go').textContent = 'Generate ' + g.name.toLowerCase() + ' report';
    $('riskp').value = $('riskp').dataset.touched ? $('riskp').value : (goal === 'id' ? '0.5' : '1');
  };
  goalsEl.addEventListener('change', e => { if (e.target.name === 'goal') { goal = e.target.value; store.set('sr.goal', goal); preview(); } });
  $('riskp').addEventListener('input', () => { $('riskp').dataset.touched = 1; });
  const saved = store.get('sr.inputs', {});
  if (saved.cap) $('cap').value = saved.cap;
  if (saved.deep) $('deep').checked = true;
  preview();

  // ------------------------------------------------------------ progress
  const STEPS = [['sym', 'Find the stock'], ['px', 'Daily and weekly prices'], ['nf', 'Nifty 50 regime'], ['calc', 'Indicators and candle patterns'], ['res', 'Research with Claude (web search)'], ['eval', 'Apply the playbook']];
  const prog = $('prog');
  const stepState = {};
  const drawSteps = () => {
    prog.innerHTML = STEPS.map(([k, t]) => { const s = stepState[k] || {}; return `<li class="${s.st || ''}"><span>${esc(t)}</span><em>${esc(s.note || '')}</em></li>`; }).join('');
  };
  const step = (k, st, note) => { stepState[k] = { st, note: note || '' }; drawSteps(); };
  const say = (msg, tone) => { const m = $('msg'); m.textContent = msg || ''; m.className = tone || ''; m.hidden = !msg; };

  // ------------------------------------------------------------ Alpha Vantage
  let lastAv = 0;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function av(tool, input, cacheMs, refresh) {
    if (!caps.mcp) throw Object.assign(new Error('Connectors are not available in this view. Open the page in Claude, signed in.'), { fatal: true });
    const wait = 1250 - (Date.now() - lastAv);
    if (wait > 0) await sleep(wait);
    lastAv = Date.now();
    let res;
    try {
      res = await caps.mcp.callTool(AV, tool, input, { cache: { staleTime: cacheMs, gcTime: Math.max(cacheMs, 864e5), refresh: !!refresh } });
    } catch (e) {
      const code = e && e.code;
      const m = (window.SR_WEB && e && e.webMsg) || {
        server_not_connected: 'Alpha Vantage is not connected. Add it in claude.ai Settings → Connectors, then try again.',
        needs_reauth: 'Alpha Vantage needs to be reconnected in claude.ai Settings → Connectors.',
        not_in_manifest: 'This page was not allowed to use Alpha Vantage. Reload and allow it when asked.',
        blocked_by_policy: 'Alpha Vantage is unavailable to this page.',
        approval_required: 'Approve the Alpha Vantage request to continue.',
        response_too_large: 'Alpha Vantage sent more data than the page can receive.',
        held_export: (e && e.message) || 'Connectors cannot run on this copy of the page.'
      }[code];
      throw Object.assign(new Error(m || ('Alpha Vantage call failed' + (e && e.message ? ': ' + e.message : ''))), { fatal: !!m, code });
    }
    const texts = ((res && res.content) || []).filter(b => b && b.type === 'text').map(b => b.text);
    let p = res && res.payload;
    const csv = texts.find(t => /^\s*timestamp,/i.test(t));
    if (csv) p = csv;
    else if (p === undefined || p === null || (typeof p === 'object' && !Array.isArray(p) && !Object.keys(p).some(k => /time series|bestMatches|error|Information|Note/i.test(k)))) {
      const t = texts.join('\n').trim();
      if (t) { try { p = JSON.parse(t); } catch (_) { p = t; } }
    }
    if (typeof p === 'string') { const s = p.trim(); if (s[0] === '{' || s[0] === '[') { try { p = JSON.parse(s); } catch (_) { } } }
    if (p && typeof p === 'object' && !Array.isArray(p)) {
      const msg = p.error ? (p.error.message || p.error.detail || 'error') : (p['Error Message'] || p.Information || p.Note);
      if (msg) {
        const rate = /rate limit|requests per day|25 requests|spreading out|per second|premium/i.test(msg);
        throw Object.assign(new Error(rate ? 'Alpha Vantage limit reached: the free key allows 25 requests a day. This report needs 2–3 (cached for 6 hours). Try again later or upgrade the key.' : msg), { rate, invalid: /invalid api call|not found|no data/i.test(msg) });
      }
      if (p.preview) throw new Error('Alpha Vantage returned a preview instead of the full price history.');
    }
    return p;
  }
  function toBars(p) {
    let out = [];
    if (typeof p === 'string') {
      const lines = p.trim().split(/\r?\n/), head = lines[0].split(',').map(s => s.trim().toLowerCase());
      const ix = k => head.indexOf(k);
      const iT = ix('timestamp'), iO = ix('open'), iH = ix('high'), iL = ix('low'), iC = ix('close'), iA = ix('adjusted close'), iV = ix('volume');
      if (iT < 0 || iC < 0) throw new Error('Unexpected price data from Alpha Vantage.');
      for (let k = 1; k < lines.length; k++) {
        const f = lines[k].split(',');
        if (f.length < 5) continue;
        const b = { t: f[iT].trim(), o: +f[iO], h: +f[iH], l: +f[iL], c: +f[iC], v: +f[iV] || 0 };
        if (iA >= 0) b.adj = +f[iA];
        out.push(b);
      }
    } else if (p && typeof p === 'object') {
      const key = Object.keys(p).find(k => /time series/i.test(k));
      if (!key) throw new Error('Unexpected price data from Alpha Vantage.');
      out = Object.entries(p[key]).map(([t, x]) => {
        const g = re => { const k = Object.keys(x).find(z => re.test(z)); return k ? +x[k] : NaN; };
        const b = { t, o: g(/open/), h: g(/high/), l: g(/low/), c: g(/\d\. close/), v: g(/volume/) || 0 };
        const a = g(/adjusted close/); if (isFinite(a)) b.adj = a;
        return b;
      });
    }
    out = out.filter(b => [b.o, b.h, b.l, b.c].every(isFinite) && b.c > 0).map(b => ({ ...b, h: Math.max(b.h, b.o, b.c), l: Math.min(b.l, b.o, b.c) }));
    return out.sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
  }
  async function resolve(input, refresh, force) {
    const raw = input.trim();
    const plain = raw.toUpperCase().replace(/\.(NS|NSE|BO|BSE)$/, '');
    if (!force && /^[A-Z0-9&\-]{2,20}$/.test(plain) && !/\s/.test(raw)) return { sym: plain + '.BSE', name: null, guessed: true };
    const p = await av('SYMBOL_SEARCH', { keywords: raw, datatype: 'json' }, 7 * 864e5, refresh);
    const m = (p && p.bestMatches || []).find(x => /india|bombay/i.test(x['4. region'] || ''));
    if (!m) throw new Error('No Indian (BSE) listing found for “' + raw + '”. Try the NSE symbol, e.g. TATAMOTORS.');
    return { sym: m['1. symbol'], name: m['2. name'], guessed: false };
  }
  async function fetchSeries(sym, refresh) {
    const dp = await av('TIME_SERIES_DAILY', { symbol: sym, outputsize: 'compact', datatype: 'csv' }, 6 * 36e5, refresh);
    const daily = toBars(dp);
    if (daily.length < 40) throw Object.assign(new Error('Not enough daily history for ' + sym + '.'), { invalid: daily.length === 0 });
    const wp = await av('TIME_SERIES_WEEKLY_ADJUSTED', { symbol: sym, datatype: 'csv', return_full_data: true }, 12 * 36e5, refresh);
    let weekly = toBars(wp).slice(-600);
    return { daily, weekly };
  }
  function adjust(daily, weekly) {
    const steps = I.splitSteps(weekly);
    const wAdj = I.applySteps(weekly, steps, false);
    steps.forEach(s => {
      s.day = s.t;
      let best = null;
      for (let k = 1; k < daily.length; k++) {
        const d = daily[k];
        if (d.t <= s.prevT || d.t > s.t) continue;
        const r = d.o / daily[k - 1].c;
        if (Math.abs(r / s.ratio - 1) < 0.15 && (!best || Math.abs(r / s.ratio - 1) < best.e)) best = { t: d.t, e: Math.abs(r / s.ratio - 1) };
      }
      if (best) s.day = best.t;
    });
    return { daily: I.applySteps(daily, steps, true), weekly: wAdj, steps };
  }

  // ------------------------------------------------------------ Claude research
  const GOALNAME = { lt: 'long-term investment', st: 'short-term positional (1–6 months)', sw: 'swing trade (2 days to 3 weeks)', id: 'intraday trade' };
  const techLines = (T, sym) => {
    const N = T.nifty, r = FM.rs, p = FM.pct;
    return [
      `Last close ${r(T.price)} on ${T.date} (${sym}); 52-week range ${r(T.lo52)}–${r(T.hi52)}, ${T.offHigh.toFixed(1)}% below the high`,
      `Returns: 1 month ${p(T.ret.m1)}, 3 months ${p(T.ret.m3)}, 6 months ${p(T.ret.m6)}, 1 year ${p(T.ret.y1)}` + (N ? `; Nifty 50 over 13 weeks ${p(N.r13)}` : ''),
      `Trend: ${T.price > T.dma200 ? 'above' : 'below'} the 200-DMA (${r(T.dma200)}), 50-DMA ${r(T.sma50)}, ${T.golden ? 'golden' : 'death'} cross; SuperTrend ${T.stUp ? 'green' : 'red'}; RSI(14) ${T.rsi.toFixed(1)}; ADX ${T.adx.toFixed(0)}`,
      `Weekly: MACD ${T.wmacd > T.wmacdSig ? 'above' : 'below'} signal, RSI ${T.wrsi.toFixed(0)}`
    ].map(x => '- ' + x).join('\n');
  };
  const SCHEMA = window.SR_SCHEMA;
  function buildPrompt(goalK, T, sym, input, name) {
    return `You are researching an Indian listed company for a ${GOALNAME[goalK]} report. Today is ${F.today()} (India).
Stock asked for: "${input}". Price data comes from the BSE ticker ${sym}${name ? ' (' + name + ')' : ''}.

Use web search to find current, verifiable figures. Prefer the screener.in company page (consolidated figures), NSE and BSE filings and shareholding patterns, the company's results and investor presentations, credit-rating rationales and reputable financial news. Use consolidated figures where the company has subsidiaries. Never guess: if a value cannot be found, use null. Percentages are plain numbers (15.2 means 15.2%). Money is in ₹ crore. Dates are YYYY-MM-DD.

Price facts the page already computed from exchange data (do not search for these):
${techLines(T, sym)}

Reply with only one JSON object inside a \`\`\`json code block, with these keys:
{
${SCHEMA.common},
${SCHEMA[goalK]}
}
Keep every string under 220 characters and every list within its maximum. Keep the whole answer compact: do not add keys, comments or explanation outside the JSON.`;
  }
  const looksNum = /^[₹\s]*[-+]?[\d,]*\.?\d+\s*(%|x|×|cr)?$/i;
  function coerce(o) {
    if (Array.isArray(o)) return o.map(coerce);
    if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = coerce(o[k]); return r; }
    if (typeof o === 'string') { const t = o.trim().replace(/^[\u2212\u2013]/, '-'); if (looksNum.test(t) && !/^\d{4}-\d{2}-\d{2}$/.test(t)) { const n = parseFloat(t.replace(/[₹,\s%x×]|cr/gi, '')); return isFinite(n) ? n : o; } }
    if (o === 'null') return null;
    return o;
  }
  function parseFacts(text) {
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    let s = m ? m[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    s = s.replace(/,\s*([}\]])/g, '$1');
    return coerce(JSON.parse(s));
  }
  let ctl = null;
  async function research(goalK, T, sym, input, name, deep, refresh) {
    if (!caps.sample) return { facts: null, sources: [], note: 'Claude is not available in this view, so the report uses price data only.' };
    const lim = await caps.sample.limits().catch(() => null);
    const web = !!(lim && lim.webSearch);
    ctl = new AbortController();
    $('stop').hidden = false;
    const t0 = Date.now();
    const lbl = window.SR_WEB && window.SR_WEB.paste && window.SR_WEB.paste() ? 'waiting for your pasted answer' : 'thinking';
    const tick = setInterval(() => step('res', 'on', lbl + ' · ' + Math.round((Date.now() - t0) / 1000) + ' s'), 1000);
    try {
      const prompt = buildPrompt(goalK, T, sym, input, name);
      const r = await caps.sample(prompt, {
        webSearch: web, modelTier: deep ? 'complex' : 'default', signal: ctl.signal,
        cache: { gcTime: 6 * 36e5, refresh: !!refresh },
        onText: ({ text }) => step('res', 'on', 'writing · ' + Math.round((Date.now() - t0) / 1000) + ' s · ' + text.length.toLocaleString() + ' characters')
      });
      let facts = null, note = '';
      try { facts = parseFacts(r.text); } catch (e) { note = 'Claude\u2019s answer could not be read as data' + (r.truncated ? ' (it was cut short)' : '') + '. Fundamental checks show “—”. Try Refresh research.'; }
      if (!web && facts) note = (note ? note + ' ' : '') + 'Web search is not available in this view, so figures come from Claude\u2019s own knowledge and may be out of date.';
      return { facts, sources: (r.sources || []).filter(s => s && /^https:\/\//.test(s.url)), note, web };
    } catch (e) {
      const code = e && e.code;
      const msg = (window.SR_WEB && e && e.webMsg) || {
        cancelled: 'Research stopped. The report below uses price data only.',
        not_granted: 'Claude was not allowed for this page, so the report uses price data only.',
        sampling_disabled: 'Claude is not available for this account here; price data only.',
        rate_limited: 'Your Claude usage limit was reached; the report uses price data only. Try again later.',
        session_expired: 'Sign in to Claude again to add the research.',
        refused: 'Claude declined this research request; price data only.'
      }[code] || 'The research step failed (' + (code || 'error') + '). The report uses price data only — try Refresh research.';
      return { facts: null, sources: [], note: msg };
    } finally { clearInterval(tick); $('stop').hidden = true; ctl = null; }
  }
  $('stop').addEventListener('click', () => ctl && ctl.abort());

  // ------------------------------------------------------------ run
  let current = null, busy = false;
  async function run(opts = {}) {
    if (busy) return;
    const input = opts.input || $('sym').value.trim();
    if (!input) { say('Type a stock name or NSE symbol first.', 'bad'); $('sym').focus(); return; }
    const capital = Math.max(10000, parseFloat($('cap').value.replace(/[^\d.]/g, '')) || 500000);
    const riskPct = Math.min(5, Math.max(0.1, parseFloat($('riskp').value) || 1));
    const deep = $('deep').checked;
    store.set('sr.inputs', { cap: $('cap').value, deep });
    busy = true; $('go').disabled = true; say('');
    Object.keys(stepState).forEach(k => delete stepState[k]);
    $('progwrap').hidden = false; drawSteps();
    await capReady;
    let meta = { input, goal, capital, riskPct, deep, at: new Date().toISOString() };
    try {
      step('sym', 'on');
      let rsv = opts.sym ? { sym: opts.sym, name: opts.name } : await resolve(input, opts.refreshData);
      step('sym', 'ok', rsv.sym.replace('.BSE', '') + (rsv.name ? ' · ' + rsv.name : ''));
      step('px', 'on');
      let series;
      try { series = await fetchSeries(rsv.sym, opts.refreshData); }
      catch (e) {
        if (e.invalid && rsv.guessed) {
          step('sym', 'on', 'searching by name');
          rsv = await resolve(input, opts.refreshData, true);
          step('sym', 'ok', rsv.sym.replace('.BSE', '') + ' · ' + (rsv.name || ''));
          series = await fetchSeries(rsv.sym, opts.refreshData);
        } else throw e;
      }
      step('px', 'ok', series.daily.length + ' sessions · ' + series.weekly.length + ' weeks · to ' + series.daily[series.daily.length - 1].t);
      step('nf', 'on');
      let nifty = null;
      try { const np = await av('TIME_SERIES_WEEKLY_ADJUSTED', { symbol: NIFTY, datatype: 'csv', return_full_data: true }, 12 * 36e5, opts.refreshData); nifty = toBars(np).slice(-600); nifty = I.applySteps(nifty, I.splitSteps(nifty), false); step('nf', 'ok', 'Nifty BeES as the index proxy'); }
      catch (e) { if (e.fatal) throw e; step('nf', 'err', 'skipped — ' + e.message); }
      step('calc', 'on');
      const adj = adjust(series.daily, series.weekly);
      const T = F.tech(adj.daily, adj.weekly, nifty);
      step('calc', 'ok', (T.patD.length + T.patW.length) + ' candle signals · ' + (adj.steps.length ? adj.steps.length + ' bonus/split adjusted' : 'no splits to adjust'));
      step('res', 'on', 'asking Claude');
      const rr = await research(goal, T, rsv.sym, input, rsv.name, deep, opts.refreshResearch);
      step('res', rr.facts ? 'ok' : 'err', rr.facts ? (rr.sources.length + ' web sources') : 'price data only');
      step('eval', 'on');
      meta = { ...meta, sym: rsv.sym, name: rsv.name, steps: adj.steps.map(s => ({ day: s.day, ratio: s.ratio })), note: rr.note, web: rr.web };
      let kit = null;
      try { if (window.TOOLS) { const R0 = F.evaluate(goal, T, rr.facts, { capital, riskPct, today: meta.at.slice(0, 10) }); kit = window.TOOLS.run(goal, { daily: adj.daily, weekly: adj.weekly.slice(-600), T, facts: rr.facts, R: R0, mainRows: F.indRows(T) }); } } catch (e) { kit = null; }
      let px = null;
      try { if (window.MORE) px = window.MORE.price(goal, { daily: adj.daily, weekly: adj.weekly.slice(-600), nifty, T }); } catch (e) { px = null; }
      const rec = { id: rsv.sym + ':' + goal + ':' + T.date, meta, T, facts: rr.facts, sources: rr.sources, kit, px };
      render(rec);
      step('eval', 'ok');
      saveHistory(rec);
      if (rr.note) say(rr.note, 'mid');
    } catch (e) {
      const k = Object.keys(stepState).find(k => stepState[k].st === 'on');
      if (k) step(k, 'err', 'failed');
      say(e.message || String(e), 'bad');
    } finally { busy = false; $('go').disabled = false; }
  }
  $('f').addEventListener('submit', e => { e.preventDefault(); run(); });
  document.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { $('sym').value = b.dataset.s; $('sym').focus(); }));

  // ------------------------------------------------------------ history
  function saveHistory(rec) {
    let h = store.get('sr.hist.v1', []);
    h = [rec, ...h.filter(x => x.id !== rec.id)].slice(0, 10);
    while (h.length && !store.set('sr.hist.v1', h)) h.pop();
    drawHistory();
  }
  function drawHistory() {
    const h = store.get('sr.hist.v1', []);
    $('hist').hidden = !h.length;
    $('histlist').innerHTML = h.map((r, i) => {
      const R = safeEval(r);
      return `<li><button class="hb" data-i="${i}"><b>${esc(r.meta.sym.replace('.BSE', ''))}</b><span>${esc(F.GOALS[r.meta.goal].name)}</span><span class="t-${R ? R.verdict.tone : 'mid'}">${esc(R ? R.verdict.label : '—')}</span><em>${esc(r.T.date)}</em></button></li>`;
    }).join('');
  }
  $('histlist').addEventListener('click', e => {
    const b = e.target.closest('.hb'); if (!b) return;
    const r = store.get('sr.hist.v1', [])[+b.dataset.i]; if (r) { render(r); $('report').scrollIntoView({ behavior: 'smooth' }); }
  });
  $('clearhist').addEventListener('click', () => { store.set('sr.hist.v1', []); drawHistory(); });
  const safeEval = r => { try { return F.evaluate(r.meta.goal, r.T, r.facts, { capital: r.meta.capital, riskPct: r.meta.riskPct, today: r.meta.at.slice(0, 10) }); } catch (e) { return null; } };

  // ------------------------------------------------------------ rendering helpers
  const rs = FM.rs, pc = FM.pct, fx = FM.fmt;
  const BADGE = { pass: ['Pass', 'ok'], fail: ['Fail', 'no'], na: ['No data', 'na'], live: ['At the open', 'na'], info: ['Note', 'na'] };
  const badge = s => { const b = BADGE[s] || BADGE.na; return `<span class="bd ${b[1]}">${b[0]}</span>`; };
  const yes = ok => ok === true ? '<span class="bd ok">Yes</span>' : ok === false ? '<span class="bd no">No</span>' : '<span class="bd na">No data</span>';
  const table = (head, rows, cls = 'stack') => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const sec = (id, title, note, body) => `<section class="rs" id="${id}"><div class="rl"><h3>${esc(title)}</h3>${note ? `<p>${note}</p>` : ''}</div><div class="rc">${body}</div></section>`;
  const bars = items => `<div class="bars">${items.map(b => `<div class="br"><div class="bt"><span>${esc(b.k)}</span><b>${isN(b.v) ? b.v + ' / ' + b.max : '—'}</b></div><div class="bk"><i style="width:${isN(b.v) ? Math.round(b.v / b.max * 100) : 0}%"></i></div>${b.why ? `<p>${esc(b.why)}</p>` : ''}</div>`).join('')}</div>`;
  const list = (arr, cls) => (arr = typeof arr === 'string' && arr ? [arr] : arr, Array.isArray(arr) && arr.length) ? `<ul class="${cls || 'dot'}">${arr.map(x => `<li>${esc(typeof x === 'string' ? x : JSON.stringify(x))}</li>`).join('')}</ul>` : '<p class="mut">Not available.</p>';
  const stars = n => '<span aria-label="' + (n || 0) + ' of 5 stars">' + '★'.repeat(n || 0) + '<i>' + '★'.repeat(5 - (n || 0)) + '</i></span>';
  const v = (x, d = 1, s = '') => fx(x, d, s);
  const dateNice = t => { try { return new Date(t + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return t; } };

  function gatesSec(R, title) {
    const pass = R.gates.filter(g => g.status === 'pass').length, total = R.gates.length;
    return sec('r-gates', title || 'Must-pass gates', `${pass} of ${total} cleared. ★ marks the core gates.`, table(['Gate', 'Rule', 'This stock', 'Result'],
      R.gates.map(g => `<tr class="s-${g.status}"><td>${g.core ? '★ ' : ''}${esc(g.label)}</td><td>${esc(g.rule)}</td><td>${esc(g.value)}</td><td>${badge(g.status)}</td></tr>`)));
  }
  function killSec(R, title, note) {
    const hits = R.killers.filter(k => k.status === 'fail').length;
    return sec('r-kill', title, note.replace('{n}', hits), table(['Trigger', 'This stock', 'Hit?'],
      R.killers.map(k => `<tr class="s-${k.status}"><td>${esc(k.label)}${k.note ? `<small>${esc(k.note)}</small>` : ''}</td><td>${esc(k.value || '')}</td><td>${k.status === 'fail' ? '<span class="bd no">Hit</span>' : k.status === 'pass' ? '<span class="bd ok">Clear</span>' : '<span class="bd na">Check</span>'}</td></tr>`)));
  }
  function msSec(R, title) {
    const sc = R.msScore;
    const band = sc >= 8 ? 'strong — full planned size' : sc >= 5 ? 'average — smaller size or wait for one more confirmation' : 'weak — skip; cash is a position';
    return sec('r-ms', title || 'Master scorecard', `<b class="big">${sc}<small>/10</small></b> ${esc(band)}`, `<ol class="chk">${R.ms.map(x => `<li class="${x.ok === true ? 'y' : x.ok === false ? 'n' : 'u'}"><span>${esc(x.label)}</span>${yes(x.ok)}</li>`).join('')}</ol>`);
  }
  const tone = t => t === 'sell' ? 'sg-r' : t === 'na' ? 'sg-na' : t === 'buy' ? 'sg-b' : '';
  function kitSec(kit) {
    const c = kit.cnt;
    const tally = x => [['buy', 'buy'], ['hold', 'hold / wait'], ['sell', 'sell'], ['info', 'context'], ['na', 'need live data']].filter(([k]) => x[k]).map(([k, l]) => x[k] + ' ' + l).join(' · ');
    const grp = g => { const n = { buy: 0, hold: 0, sell: 0, info: 0, na: 0 }; g.rows.forEach(r => n[r.tone]++); return `<details class="kit"${g.core ? ' open' : ''}><summary>${esc(g.label)} <span class="mut">${g.rows.length} · ${esc(tally(n))}</span></summary>${table(['Indicator', 'Reading', 'Signal'], g.rows.map(r => `<tr class="t-${r.tone}"><td><span class="mut">#${r.n}</span> ${esc(r.name)}</td><td>${esc(r.read)}</td><td class="sig ${tone(r.tone)}">${esc(r.sig)}</td></tr>`))}</details>`; };
    return sec('r-kit', 'Full indicator toolkit', `<b class="big">${kit.total}</b> tools — every one ${esc(kit.title)} lists, read on the ${esc(kit.tf)} chart. ${esc(tally(c))}`,
      `<p class="mut">Numbered as in the Indicators Encyclopedia. Use at most one tool per family alongside the core set; tools marked “need live data” are read on your broker’s live chart.</p>` + kit.groups.map(grp).join(''));
  }
  const ckList = items => `<ol class="chk">${items.map(x => `<li class="${x.ok === true ? 'y' : x.ok === false ? 'n' : 'u'}"><span>${esc(x.label)}${x.value ? ` <small>${esc(x.value)}</small>` : ''}</span>${x.ok === null ? '<span class="bd na">Check</span>' : yes(x.ok)}</li>`).join('')}</ol>`;
  function checkSec(C) {
    const items = C.blocks.flatMap(b => b.items), y = items.filter(x => x.ok === true).length, n = items.filter(x => x.ok === false).length, u = items.length - y - n;
    let h = `<div class="two">${C.blocks.map(b => `<div><h4>${esc(b.name)}</h4>${ckList(b.items)}</div>`).join('')}</div>`;
    if (C.screens) h += C.screens.map(sc => `<h4>${esc(sc.name)} ${sc.ok === undefined ? '' : sc.ok === true ? '<span class="bd ok">Passes</span>' : sc.ok === false ? '<span class="bd no">Fails</span>' : '<span class="bd na">Incomplete</span>'}</h4>${sc.passed ? `<p class="mut">${esc(sc.passed)}</p>` : ''}${sc.query ? `<pre class="q">${esc(sc.query)}</pre>` : ''}${sc.manual ? '<p><b>Then by hand:</b></p>' + ckList(sc.manual) : ''}${sc.items ? ckList(sc.items) : ''}${sc.note ? `<p class="mut">${esc(sc.note)}</p>` : ''}`).join('');
    if (C.rules) h += `<h4>The ten golden rules of pattern trading</h4>${ckList(C.rules)}`;
    if (C.mistakes) h += `<details><summary>Why swing traders lose — the repeatable mistakes</summary>${list(C.mistakes)}</details>`;
    return sec('r-ck', C.title, `${y} yes · ${n} no · ${u} to check by hand or without data`, h);
  }
  function levelsSec(T) {
    const row = (x, kind) => `<tr><td>${kind}</td><td class="num">${rs(x.p)}</td><td class="num">${pc((x.p / T.price - 1) * 100)}</td><td>${esc(x.src)}</td></tr>`;
    return table(['Level', 'Price', 'Distance', 'Why it matters'], [...T.resists.slice(0, 3).reverse().map(x => row(x, 'Resistance')), `<tr class="now"><td>Last close</td><td class="num">${rs(T.price)}</td><td></td><td>${esc(dateNice(T.date))}</td></tr>`, ...T.supports.slice(0, 3).map(x => row(x, 'Support'))]);
  }
  function indSec(R) {
    return table(['Indicator', 'Reading', 'Buy / hold / sell'], R.ind.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.read)}</td><td class="sig ${/^(SELL|AVOID|WEAK|LAGGARD|THIN|CHOP|RANGE|OVERSOLD|LIGHTEN|CAUTION|Deep|BELOW|LOW)/.test(x.sig) ? 'sg-r' : ''}">${esc(x.sig)}</td></tr>`));
  }
  function patSec(R, T) {
    const pr = R.pats.primary, L = R.pats.list;
    const card = p => `<li class="pc b-${p.bias}"><div class="ph"><b>${esc(p.name)}</b><span>${stars(p.stars)}</span></div>
      <p class="pm">#${p.n} · ${esc(p.bias === 'bull' ? 'bullish' : p.bias === 'bear' ? 'bearish' : 'neutral')} ${esc(p.kind)} · ${esc(dateNice(p.t))}${p.ago ? ' (' + p.ago + ' bar' + (p.ago > 1 ? 's' : '') + ' ago)' : ' (latest bar)'}${p.conf ? ' · ' + esc(p.conf) : ''}${p.vol ? ' · above-average volume' : ''}${p.zone ? ' · zone ' + rs(p.zone[0]) + '–' + rs(p.zone[1]) : ''}</p>
      <dl><dt>Entry</dt><dd>${esc(p.plan.entry)}</dd><dt>Stop</dt><dd>${esc(p.plan.stop)}${isN(p.lo) && p.bias === 'bull' ? ' (' + rs(p.lo) + ')' : isN(p.hi) && p.bias === 'bear' ? ' (' + rs(p.hi) + ')' : ''}</dd><dt>Target</dt><dd>${esc(p.plan.target)}</dd><dt>Skip when</dt><dd>${esc(p.plan.skip)}</dd></dl></li>`;
    const a = L.filter(p => pr.includes(p.n)), b = L.filter(p => !pr.includes(p.n));
    return `<p class="mut">On the ${esc(R.pats.tf)} chart, last ${R.pats.tf === 'weekly' ? '3 weeks' : '5 sessions'}. Patterns are probabilities: act only with confirmation, at a level, with volume.</p>
      <h4>In this timeframe\u2019s playbook</h4>${a.length ? `<ul class="pats">${a.map(card).join('')}</ul>` : '<p class="mut">None of this timeframe\u2019s patterns has formed.</p>'}
      ${b.length ? `<details><summary>Also on the chart (${b.length})</summary><ul class="pats">${b.map(card).join('')}</ul></details>` : ''}`;
  }
  function marketSec(T) {
    const N = T.nifty;
    if (!N) return sec('r-mkt', 'Market', '', '<p class="mut">Nifty data was not available for this run.</p>');
    const items = [['Nifty above its 200-DMA', N.above40], ['50-DMA above 200-DMA', N.golden], ['Weekly MACD above signal', N.wmacdUp], ['Monthly Coppock rising', N.coppockRising]];
    return sec('r-mkt', 'Market', `Nifty 50 through the Nifty BeES ETF · 13 weeks ${pc(N.r13)} · stock vs Nifty ${pc(T.rs13)}`, `<ol class="chk">${items.map(([k, ok]) => `<li class="${ok ? 'y' : 'n'}"><span>${esc(k)}</span>${yes(ok)}</li>`).join('')}</ol>
      <p class="mut">Never fight the index: decide the market first, then the sector, then the stock.</p>`);
  }
  function newsBlock(f) {
    const n = ((f && Array.isArray(f.news) && f.news) || []).map(x => typeof x === 'string' ? { item: x } : x || {});
    const ev = (f && f.events) || [];
    return `${n.length ? `<h4>News, last 30 days</h4><ul class="news">${n.map(x => `<li class="t-${x.tone === 'pos' ? 'good' : x.tone === 'neg' ? 'bad' : 'mid'}"><em>${esc(x.date || '')}</em> ${esc(x.item || '')}</li>`).join('')}</ul>` : ''}
      ${ev.length ? `<h4>Coming up</h4>${list(ev)}` : ''}`;
  }
  function riskBlock(f) {
    if (!f) return '<p class="mut">Research was not added to this report.</p>';
    return `${f.thesisFor ? `<div class="two"><div><h4>Reasons for</h4>${list(f.thesisFor)}</div><div><h4>Reasons for caution</h4>${list(f.thesisAgainst)}</div></div>` : ''}
      ${Array.isArray(f.risks) && f.risks.length ? `<h4>Risks, ranked</h4>${table(['Risk', 'What would show it is happening'], f.risks.map(r => typeof r === 'string' ? { risk: r } : r || {}).map(r => `<tr><td>${esc(r.risk)}</td><td>${esc(r.trigger || '')}</td></tr>`))}` : ''}
      ${f.killCriteria ? `<h4>Kill criteria — what would change the view</h4>${list(f.killCriteria)}` : ''}
      ${f.catalysts && f.catalysts.length ? `<h4>Catalysts</h4>${list(f.catalysts)}` : ''}
      <h4>Monitor</h4>${list(f.monitor)}`;
  }
  function planRows(p, tf) {
    if (!p) return '<p class="mut">No stop below the price could be placed sensibly, so no plan.</p>';
    return `<div class="plan">
      <div><span>Entry trigger</span><b>${rs(p.entry)}</b></div>
      <div><span>Stop-loss</span><b class="r">${rs(p.stop)}</b><em>${fx(p.riskPct, 1)}% below entry</em></div>
      ${p.targets.map((t, i) => `<div><span>Target ${i + 1}</span><b>${rs(t.p)}</b><em>${fx(t.rr, 1)} R · ${esc(t.src.split(' · ')[0])}</em></div>`).join('')}
      <div><span>Quantity</span><b>${p.qty.toLocaleString('en-IN')}</b><em>${rs(p.value)} · ${fx(p.valuePct, 0)}% of capital · risk ${rs(p.riskRs)}${p.capped ? ' · capped at a quarter of capital (risk alone allows ' + p.qtyRisk.toLocaleString('en-IN') + ')' : ''}</em></div></div>
      ${p.rrOk ? '' : `<p class="warn">No logical target offers 2:1 reward to risk from here — the trade fails the reward : risk gate.</p>`}`;
  }

  // sections described as data by more.js
  const partHtml = p => p.h ? `<h4>${esc(p.h)}</h4>` : p.p ? `<p>${esc(p.p)}</p>` : p.muted ? `<p class="mut">${esc(p.muted)}</p>` : p.list ? list(p.list) : p.checks ? ckList(p.checks)
    : p.table ? table(p.table.head, p.table.rows.map(r => `<tr>${r.map((c, i) => `<td${i && /^[\u2212+\-]?\u20b9?[\d,.]+%?\u00d7?$/.test(c) ? ' class="num"' : ''}>${esc(c)}</td>`).join('')}</tr>`))
    : p.fold ? `<details class="kit"${p.fold.open ? ' open' : ''}><summary>${esc(p.fold.summary)}</summary>${p.fold.parts.map(partHtml).join('')}</details>` : '';
  const dataSec = s => sec(s.id, s.title, /<b/.test(s.note || '') ? s.note : esc(s.note || ''), s.parts.map(partHtml).join(''));
  const moreFor = (rec, R, f, opt) => { try { return window.MORE ? window.MORE.sections(rec.meta.goal, { T: rec.T, f, R, px: rec.px, opt }) : { study: [], tail: [] }; } catch (e) { return { study: [], tail: [] }; } };

  // ------------------------------------------------------------ the report
  function render(rec) {
    current = rec;
    const { meta, T, facts: f0 } = rec;
    const f = f0 || {};
    const opt = { capital: meta.capital, riskPct: meta.riskPct, today: meta.at.slice(0, 10) };
    const R = F.evaluate(meta.goal, T, f0, opt);
    const g = F.GOALS[meta.goal];
    const name = f.company || meta.name || meta.sym.replace('.BSE', '');
    const sym = (f.nse || meta.sym.replace('.BSE', '')).toUpperCase();
    const kHits = R.killers.filter(k => k.status === 'fail').length, gPass = R.gates.filter(x => x.status === 'pass').length;
    const figs = [[rs(T.price), 'Last close, ' + dateNice(T.date)], [gPass + '/' + R.gates.length, 'Gates cleared']];
    if (R.goal === 'lt') figs.push([isN(R.total) ? R.total : '—', 'Scorecard / 100'], [isN(R.er) ? pc(R.er) : '—', 'Expected 12-month return']);
    if (R.goal === 'st') figs.push([R.msScore + '/10', 'Master scorecard'], [kHits + '/' + R.killers.length, 'Killers hit']);
    if (R.goal === 'sw') figs.push([R.msScore + '/10', 'Master scorecard'], [R.hbTotal + '/100', 'Handbook score']);
    if (R.goal === 'id') figs.push([R.inPlay.filter(x => x.ok).length + '/5', 'In-play overlays'], [R.dayType, 'Expected session']);
    const toc = [];
    const S = [];
    const add = (id, label, html) => { toc.push([id, label]); S.push(html); };
    // summary
    add('r-sum', 'Summary', sec('r-sum', 'Summary', f.dataAsOf ? 'Figures as of ' + esc(f.dataAsOf) : '', `${f.summary ? `<p class="lead">${esc(f.summary)}</p>` : '<p class="mut">No research summary — this report is built from price data.</p>'}
      <div class="kv">${[['Sector', f.sector], ['Industry', f.industry], ['Market cap', FM.cr(f.mcapCr)], ['NSE volume (1-month avg)', FM.lakh(f.avgVol1mNse)], ['F&O', f.fno === true ? 'Yes' : f.fno === false ? 'No' : '—'], ['Surveillance', f.surveillance || '—'], ['Last result', f.lastResult ? (f.lastResult.period || '') + ' · ' + (f.lastResult.date || '') : '—'], ['Next result', f.nextResultDate || 'not announced']].map(([k, x]) => `<div><span>${esc(k)}</span><b>${esc(x || '—')}</b></div>`).join('')}</div>`));
    add('r-gates', 'Gates', gatesSec(R));
    if (R.goal === 'lt') {
      add('r-kill', 'Kill-list', killSec(R, 'Forensic kill-list', '{n} hit. Any one fail = rejected, no debate.'));
      const vb = (f.valuation || {});
      const scen = ['bear', 'base', 'bull'].map(k => [k, vb[k]]).filter(x => x[1]);
      add('r-score', 'Scorecard', sec('r-score', 'Long-term scorecard', `<b class="big">${isN(R.total) ? R.total : '—'}<small>/100</small></b> ${esc(R.band || 'incomplete')} · 80+ Buy if valuation ≥ 9 · 65–79 Accumulate · 50–64 Hold · below 50 Avoid`,
        bars(R.blocks) + (scen.length ? `<h4>Value in 12 months</h4>${table(['Case', 'Probability', 'Value', 'vs price'], scen.map(([k, x]) => `<tr><td>${esc(k[0].toUpperCase() + k.slice(1))}</td><td class="num">${isN(x.prob) ? Math.round(x.prob * 100) + '%' : '—'}</td><td class="num">${rs(x.value)}</td><td class="num">${pc((x.value / T.price - 1) * 100)}</td></tr>`).concat([`<tr class="now"><td>Probability-weighted</td><td></td><td class="num">${rs(R.ev)}</td><td class="num">${pc(isN(R.ev) ? (R.ev / T.price - 1) * 100 : null)}</td></tr>`]))}
          <p>Expected total return incl. dividend <b>${pc(R.er)}</b> → <b>${esc(R.erBand || '—')}</b> on the handbook\u2019s scale (Buy > +20% · Accumulate +10–20% · Hold 0–10% · Reduce −10–0% · Sell < −10%).</p>${vb.method ? `<p class="mut">${esc(vb.method)}${vb.note ? ' — ' + esc(vb.note) : ''}</p>` : ''}` : '')));
      const fr = f.forces || {};
      add('r-biz', 'Business', sec('r-biz', 'Business, moat, management', '', `<div class="two"><div><h4>Business</h4><p>${esc(f.business || '—')}</p><h4>Moat</h4><p>${esc(f.moat || '—')}</p></div><div><h4>Management and governance</h4><p>${esc(f.management || '—')}</p><h4>Growth runway</h4><p>${esc(f.growthRunway || '—')}</p></div></div>
        ${Object.keys(fr).length ? `<h4>Industry forces (5 = favourable)</h4>${bars([['Rivalry', 'rivalry'], ['New entrants', 'entrants'], ['Substitutes', 'substitutes'], ['Buyer power', 'buyers'], ['Supplier power', 'suppliers']].map(([k, key]) => ({ k, v: isN(fr[key]) ? fr[key] : null, max: 5 })))}` : ''}`));
      const fin = ['bank', 'nbfc', 'insurer'].includes(f.type);
      const m = (k, val, ideal) => `<tr><td>${esc(k)}</td><td class="num">${esc(val)}</td><td>${esc(ideal)}</td></tr>`;
      const ey = isN(f.pe) && f.pe > 0 ? 100 / f.pe : null;
      add('r-fin', 'Financials', sec('r-fin', 'Fundamental engine', 'India ranges from Volume 1 §5 and the handbook\u2019s cheat sheet', table(['Metric', 'This stock', 'Ideal (India)'], [
        m('ROCE / 5-yr average', v(f.roce, 1, '%') + ' / ' + v(f.roce5yAvg, 1, '%'), fin ? 'skip for lenders' : '> 15% good · > 20% excellent'),
        m('ROE / ROA', v(f.roe, 1, '%') + ' / ' + v(f.roa, 2, '%'), fin ? 'ROA > 1% bank, > 2% NBFC · ROE > 13–15%' : 'ROE > 15% · ROA > 5–7%'),
        m('OPM / long-run average', v(f.opm, 1, '%') + ' / ' + v(f.opmAvg, 1, '%'), 'stable or rising; latest not 5+ pts above the 10-yr average'),
        m('Sales CAGR 3Y / 5Y', v(f.salesCagr3y, 1, '%') + ' / ' + v(f.salesCagr5y, 1, '%'), '5Y > 10–12% and 3Y > 8%'),
        m('Profit CAGR 3Y / 5Y · EPS 5Y', v(f.profitCagr3y, 1, '%') + ' / ' + v(f.profitCagr5y, 1, '%') + ' · ' + v(f.epsCagr5y, 1, '%'), 'profit > 12–15%; EPS within 2–3 pts'),
        m('Debt to equity · net debt / EBITDA', v(f.de, 2) + ' · ' + v(f.netDebtEbitda, 1), '< 0.5 · < 2'),
        m('Interest cover · current ratio', v(f.intCover, 1, '×') + ' · ' + v(f.currentRatio, 2), '> 4× · 1.2–3'),
        m('5-yr CFO ÷ PAT · 5-yr FCF', (isN(f.cfoPat5y) ? Math.round(f.cfoPat5y * 100) + '%' : '—') + ' · ' + FM.cr(f.fcf5yCr), '≥ 80% · positive over the cycle'),
        m('Contingent liabilities · CWIP', v(f.contingentPctNW, 1, '% of NW') + ' · ' + v(f.cwipPctGrossBlock, 0, '% of gross block'), '< 25% · 10–30%'),
        m('PE · own 5-yr median · industry', v(f.pe, 1) + ' · ' + v(f.pe5yMedian, 1) + ' · ' + v(f.industryPe, 1), 'below own median; < 40'),
        m('PB · EV/EBITDA · PEG', v(f.pb, 2) + ' · ' + v(f.evEbitda, 1) + ' · ' + v(f.peg, 2), 'PB < 3 with ROE > 15 · EV/EBITDA < 10–15 · PEG < 1–1.5'),
        m('Earnings yield · dividend yield · FCF yield', v(ey, 1, '%') + ' · ' + v(f.divYield, 2, '%') + ' · ' + v(f.fcfYield, 1, '%'), 'EY > 7–8% beats the 10-yr G-Sec · FCF yield > 4–5%'),
        m('Promoter · 1-yr change · pledge', v(f.promoterPct, 1, '%') + ' · ' + pc(f.promoterChg1y) + ' · ' + v(f.pledgePct, 1, '%'), '> 45–50% · ≥ 0 · 0%'),
        m('FII · DII · public', v(f.fiiPct, 1, '%') + ' · ' + v(f.diiPct, 1, '%') + ' · ' + v(f.publicPct, 1, '%'), 'institutions present; public < 25–30%'),
        m('Piotroski · Altman Z · rating', v(f.piotroski, 0) + ' · ' + v(f.altmanZ, 1) + ' · ' + (f.creditRating || '—'), '≥ 7 · > 3 · AA− or better if leveraged'),
        ...(fin ? [m('GNPA · NNPA · CASA · CAR · NIM', [f.gnpa, f.nnpa, f.casa, f.car, f.nim].map(x => v(x, 2, '%')).join(' · '), 'GNPA < 3% · NNPA < 1% · CASA > 35–40%')] : [])
      ])));
      add('r-time', 'Timing', sec('r-time', 'Timing — Playbook A', `Weekly chart · signal <b>${esc(R.playbook.signal)}</b>`, table(['Step', 'Rule', 'Now', 'Met?'], R.playbook.steps.map(s => `<tr><td>${esc(s.step)}</td><td>${esc(s.rule)}</td><td>${esc(s.read)}</td><td>${yes(s.ok)}</td></tr>`)) + `<p class="mut">BUY: above 200-DMA + weekly MACD positive + pullback to support. HOLD: above the 200-DMA making higher highs. SELL: weekly close below the 200-DMA, a 50/200 death cross or a weekly bearish divergence. Never average down below the 200-DMA.</p>`));
      add('r-ms', 'Scorecard 0–10', msSec(R, 'Master scorecard (long-term version)'));
      const P2 = R.plan;
      add('r-plan', 'Plan', sec('r-plan', 'Investment plan', 'Staged buying, sizing and the review line', `<div class="plan">
        <div><span>Full buy zone</span><b>${isN(P2.buyFull) ? 'below ' + rs(P2.buyFull) : '—'}</b><em>20%+ expected return</em></div>
        <div><span>Accumulate zone</span><b>${isN(P2.buyFull) ? rs(P2.buyFull) + '–' + rs(P2.buyAcc) : '—'}</b><em>10–20% expected return</em></div>
        <div><span>Maximum position</span><b>${rs(P2.amount)}</b><em>${P2.maxPct}% of ${rs(meta.capital)}${P2.small ? ' — smaller company, keep it lower' : ''}</em></div>
        <div><span>Review / stop line</span><b class="r">${rs(P2.review)}</b><em>weekly close below the 200-DMA${isN(P2.support) ? ' · major support ' + rs(P2.support) : ''}</em></div></div>
        ${table(['Tranche', 'Share of position', 'Trigger'], P2.tranches.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t[0])} · ${rs(P2.amount * parseInt(t[0]) / 100)}</td><td>${esc(t[1])}</td></tr>`))}
        <p class="mut">Exit on thesis break, not price wiggles: ROCE slipping below 13–15%, a pledge appearing, CFO/PAT degrading two years running, promoter selling accelerating. Trim if the position drifts past 5–8% of the portfolio. Review every results season.</p>`));
    }
    if (R.goal === 'st') {
      add('r-kill', 'Killers', killSec(R, 'Result-season killers', '{n} hit. Any one = rejected, or exit the same day it appears.'));
      const q = f.q || {};
      const op = Array.isArray(q.opProfitLast4Q) ? q.opProfitLast4Q.filter(isN) : [];
      const mx = Math.max(...op, 1);
      add('r-q', 'Quarter', sec('r-q', 'Quarterly results engine', esc(q.period || ''), `<div class="kv">${[['Sales', FM.cr(q.sales)], ['Sales YoY / QoQ', pc(q.salesYoY) + ' / ' + pc(q.salesQoQ)], ['PAT', FM.cr(q.pat)], ['PAT YoY / QoQ', pc(q.patYoY) + ' / ' + pc(q.patQoQ)], ['OPM now / last qtr / year ago', v(q.opm, 1, '%') + ' / ' + v(q.opmPrevQ, 1, '%') + ' / ' + v(q.opmYearAgoQ, 1, '%')], ['2-year stack (sales)', pc(q.sales2yStack)], ['Other income', v(q.otherIncomePctPbt, 0, '% of PBT')], ['Sector vs Nifty, 3 months', pc(f.sectorVsNifty3m) + (f.sectorIndex ? ' · ' + f.sectorIndex : '')]].map(([k, x]) => `<div><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}</div>
        ${op.length ? `<h4>Operating profit, last ${op.length} quarters</h4><div class="spark">${op.map(x => `<i style="height:${Math.max(4, Math.round(x / mx * 100))}%" title="${esc(FM.cr(x))}"></i>`).join('')}</div>` : ''}
        <h4>Flows</h4><div class="kv">${[['FII holding / change', v(f.fiiPct, 1, '%') + ' / ' + pc(f.fiiChgQ)], ['DII holding / change', v(f.diiPct, 1, '%') + ' / ' + pc(f.diiChgQ)], ['Promoter / pledge', v(f.promoterPct, 1, '%') + ' / ' + v(f.pledgePct, 1, '%')], ['Public holding', v(f.publicPct, 1, '%')], ['Shareholder-count spike', f.shareholderSpike === true ? 'Yes — retail froth' : f.shareholderSpike === false ? 'No' : '—'], ['Credit rating trend', f.creditRatingTrend || '—']].map(([k, x]) => `<div><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}</div>`));
      add('r-pb', 'Playbooks', sec('r-pb', 'Playbooks B and C', 'Which conditions are live today', R.playbooks.map(pb => `<h4>${esc(pb.name)}</h4><ol class="chk">${pb.steps.map(s => `<li class="${s.ok === true ? 'y' : s.ok === false ? 'n' : 'u'}"><span><b>${esc(s.step)}.</b> ${esc(s.rule)}</span>${yes(s.ok)}</li>`).join('')}</ol>`).join('')));
      add('r-ms', 'Scorecard', msSec(R));
      add('r-plan', 'Plan', sec('r-plan', 'Positional plans', 'At ' + rs(meta.capital) + ' capital, ' + meta.riskPct + '% risk per trade',
        `<h4>Playbook C — weeks to 3 months</h4>${planRows(R.plan.c)}<h4>Playbook B — one-year core holding</h4>${planRows(R.plan.b)}
        <p class="mut">Exit rules, written before entry: leave on the result that breaks the streak (sales or OPM miss) · a close below the 50-DMA (${rs(T.sma50)}) on heavy volume · or a 10–15% trailing stop, whichever comes first. Never initiate 1–2 days before a result.</p>`));
    }
    if (R.goal === 'sw') {
      add('r-kill', 'Killers', killSec(R, 'Swing killers', '{n} hit. Any one = rejected, or the open trade is closed.'));
      add('r-ms', 'Scorecard', msSec(R));
      add('r-hb', 'Handbook score', sec('r-hb', 'Handbook short-term scorecard', `<b class="big">${R.hbTotal}<small>/100</small></b> ${esc(R.hbBand)} · 75+ consider a trade · 60–74 watch list · below 60 pass`, bars(R.hb.map(x => ({ k: x.k, v: x.v, max: x.max, why: x.rule })))));
      add('r-plan', 'Trade plan', sec('r-plan', 'Playbook D trade plan', (R.setup ? 'Setup: ' + R.setup + ' · ' : 'No setup yet · ') + rs(meta.capital) + ' capital, ' + meta.riskPct + '% risk',
        planRows(R.plan.p) + `<p class="mut">Place the stop with the entry order. Trail with EMA9 (${rs(T.ema9)}) or SuperTrend (${rs(T.st)}); exit fully on a close below EMA21 (${rs(T.ema21)}), on a SuperTrend flip, or at target. Time stop: exit if nothing happens in 10–15 sessions. Hold no more than 4–6 positions.</p>`));
    }
    if (R.goal === 'id') {
      add('r-play', 'In play', sec('r-play', 'In-play overlays', 'A slot on tomorrow\u2019s list needs at least one', `<ol class="chk">${R.inPlay.map(x => `<li class="${x.ok ? 'y' : 'n'}"><span>${esc(x.k)} <small>${esc(x.v)}</small></span>${yes(x.ok)}</li>`).join('')}</ol>${f.inPlay ? `<p><b>Why it is moving:</b> ${esc(f.inPlay)}</p>` : ''}`));
      const pv = T.piv;
      add('r-lv', 'Levels', sec('r-lv', 'Session levels', `From the ${esc(dateNice(T.date))} session, valid for the next one. CPR is ${esc(T.cprType)} (${fx(pv.width, 2)}% vs ${fx(T.cprAvg, 2)}% average).`,
        table(['Level', 'Price', 'Distance'], [['R3', pv.r3], ['R2', pv.r2], ['R1', pv.r1], ['CPR top (TC)', pv.tc], ['Pivot', pv.p], ['CPR bottom (BC)', pv.bc], ['S1', pv.s1], ['S2', pv.s2], ['S3', pv.s3], ['Previous high', T.pdh], ['Previous low', T.pdl], ['Weekly pivot', T.wpiv && T.wpiv.p]].filter(x => isN(x[1])).sort((a, b) => b[1] - a[1]).map(([k, x]) => `<tr><td>${esc(k)}</td><td class="num">${rs(x)}</td><td class="num">${pc((x / T.price - 1) * 100)}</td></tr>`), 'plain')));
      add('r-bias', 'Bias', sec('r-bias', 'Day type and bias', `<b class="big bigt">${esc(R.dayType)}</b> pre-open bias: ${esc(R.bias)}`, `<div class="two"><div><h4>Long checklist · ${R.upS}/10</h4><ol class="chk">${R.up.map(x => `<li class="${x.ok === true ? 'y' : x.ok === false ? 'n' : 'u'}"><span>${esc(x.label)}</span>${yes(x.ok)}</li>`).join('')}</ol></div><div><h4>Short checklist · ${R.dnS}/10</h4><ol class="chk">${R.dn.map(x => `<li class="${x.ok === true ? 'y' : x.ok === false ? 'n' : 'u'}"><span>${esc(x.label)}</span>${yes(x.ok)}</li>`).join('')}</ol></div></div>
        <p class="mut">Direction is granted at the open, not before: long only above VWAP and the CPR top (${rs(pv.tc)}) with the 15-minute SuperTrend green; short only below VWAP and the CPR bottom (${rs(pv.bc)}). Note the opening range for 15–30 minutes first.</p>`));
      const oi = f.oi;
      add('r-plan', 'Sizing', sec('r-plan', 'Sizing and survival rules', `Risk per trade ${rs(R.riskRs)} (${meta.riskPct}% of ${rs(meta.capital)})`,
        table(['Stop distance', 'In rupees', 'Quantity', 'Position'], R.sizing.map(s => `<tr><td>${s.sp}% of price</td><td class="num">${rs(s.dist)}</td><td class="num">${s.qty.toLocaleString('en-IN')}</td><td class="num">${rs(s.value)}</td></tr>`)) +
        `<p class="mut">Put the stop on the far side of VWAP or 1× the 15-minute ATR, then read the quantity off this table. Targets: R1 / R2 for longs, S1 / S2 for shorts; trail with SuperTrend or EMA9. Daily ATR is ${rs(T.atr)} (${fx(T.atrPct, 1)}%).</p>
        <h4>Clock and survival</h4><ul class="dot"><li>No blind entries in the first 5 minutes; skip the 12–1 pm lull.</li><li>No fresh trades after ~3:00 pm; square off by 3:15–3:20 pm.</li><li>Max daily loss 1–2% of capital (${rs(meta.capital * 0.01)}–${rs(meta.capital * 0.02)}) — then close the terminal.</li><li>Two stop-outs: step away or halve size. Never average a loser or carry it overnight.</li></ul>
        <h4>Behaviour kill-list</h4>${list(R.rules)}
        ${oi ? `<h4>F&O open interest${oi.expiry ? ' · ' + esc(oi.expiry) : ''}</h4><div class="kv">${[['Price / OI read', oi.read || '—'], ['OI change', pc(oi.oiChgPct)], ['Max call OI (resistance)', rs(oi.maxCallOiStrike)], ['Max put OI (support)', rs(oi.maxPutOiStrike)], ['PCR', v(oi.pcr, 2)], ['India VIX', v(f.indiaVix, 1)]].map(([k, x]) => `<div><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}</div>` : ''}
        ${f.globalCues ? `<p><b>Global cues:</b> ${esc(f.globalCues)}</p>` : ''}`));
      add('r-kill', 'Killers', killSec(R, 'Candidate killers', '{n} hit.'));
    }
    const more = moreFor(rec, R, f0, opt);
    more.study.forEach(s => add(s.id, s.nav, dataSec(s)));
    try { const C = F.checklist(meta.goal, T, f0, R, opt); if (C) add('r-ck', 'Checklist', checkSec(C)); } catch (e) { }
    add('r-tech', 'Technicals', sec('r-tech', 'Technical view', 'Levels and the core indicators of this volume', levelsSec(T) + '<h4>Core indicators</h4>' + indSec(R)));
    if (rec.kit) add('r-kit', 'Toolkit', kitSec(rec.kit));
    add('r-pat', 'Patterns', sec('r-pat', 'Candlestick patterns', esc(g.vol) + ' set, from the 84-pattern encyclopedia', patSec(R, T)));
    if (R.goal !== 'id') add('r-mkt', 'Market', marketSec(T));
    add('r-risk', 'Risks', sec('r-risk', R.goal === 'lt' ? 'Thesis, risks and kill criteria' : 'Risks and what to watch', '', riskBlock(f0) + newsBlock(f)));
    more.tail.forEach(s => add(s.id, s.nav, dataSec(s)));
    const src = rec.sources || [];
    add('r-src', 'Sources', sec('r-src', 'Sources and data notes', '', `${src.length ? `<ol class="src">${src.slice(0, 20).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a></li>`).join('')}</ol>` : '<p class="mut">No web sources were returned for this run.</p>'}
      <ul class="dot mut"><li>Prices: Alpha Vantage, BSE feed (${esc(meta.sym)}), end of day; ${T.bars} daily sessions and ${T.weeks} weeks${meta.steps && meta.steps.length ? '; adjusted for ' + meta.steps.length + ' bonus/split event' + (meta.steps.length > 1 ? 's' : '') : ''}.</li>
      <li>200-DMA is the 40-week average (daily history covers 100 sessions). Volume ratios use BSE prints; absolute liquidity uses NSE volume from research.</li>
      <li>Nifty regime and relative strength use the Nifty BeES ETF (NIFTYBEES) as the index proxy.</li>
      <li>Fundamentals, news and valuation come from Claude with web search${meta.deep ? ' (deep mode)' : ''}; check them against filings before acting.</li></ul>`));
    const why = R.verdict.why.map(x => `<li>${esc(x)}</li>`).join('');
    $('report').innerHTML = `<article id="rep">
      <header class="rh"><div class="rhl"><p class="gl">${esc(g.name)} · ${esc(g.hold)}</p><h2 class="vl t-${R.verdict.tone}">${esc(R.verdict.label)}</h2>
        <div class="figs">${figs.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div></div>
        <div class="rhr"><h3>${esc(name)}</h3><p class="mut">${esc(sym)} · ${esc(f.sector || '')}${f.industry ? ' · ' + esc(f.industry) : ''}</p><ul class="why">${why}</ul>
        <div class="acts"><button type="button" class="dl" id="a-dl">Download report</button><button type="button" id="a-cp">Copy as text</button><button type="button" id="a-rr">Refresh research</button></div></div></header>
      <nav class="scroll toc">${toc.map(([id, l]) => `<a href="#${id}">${esc(l)}</a>`).join('')}</nav>
      ${S.join('')}
      <p class="disc">Educational analysis built from a four-timeframe trading and investing playbook — not investment advice. Publishing buy, sell or hold calls to others needs SEBI research-analyst registration. Generated ${esc(new Date(meta.at).toLocaleString('en-IN'))}. Created by <b>YASH GROWTH LABS</b> · <a href="https://www.linkedin.com/in/yaashify" target="_blank" rel="noopener noreferrer">LinkedIn</a> · <a href="https://youtube.com/@yashifyfinance" target="_blank" rel="noopener noreferrer">YouTube</a>.</p></article>`;
    $('report').hidden = false; $('preview').open = false;
    $('a-dl').hidden = !caps.downloads;
    $('a-dl').addEventListener('click', download);
    $('a-cp').addEventListener('click', copyText);
    $('a-rr').addEventListener('click', () => { $('sym').value = meta.input; goal = meta.goal; const gi = $('g-' + goal); if (gi) gi.checked = true; preview(); run({ input: meta.input, sym: meta.sym, name: meta.name, refreshResearch: true }); });
    $('report').querySelectorAll('.toc a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const t = document.getElementById(a.getAttribute('href').slice(1)); if (t) t.scrollIntoView({ behavior: 'smooth' }); }));
    current.R = R;
    if (!rec._shown) { rec._shown = 1; requestAnimationFrame(() => $('report').scrollIntoView({ behavior: 'smooth', block: 'start' })); }
  }

  // ------------------------------------------------------------ export
  function asText() {
    const { meta, T, facts } = current, R = current.R, f = facts || {};
    const L = [];
    L.push(`# ${f.company || meta.sym} — ${F.GOALS[meta.goal].name} report (${T.date})`, '', `Verdict: ${R.verdict.label}`, ...R.verdict.why.map(x => '- ' + x), '', `Last close ${FM.rs(T.price)}`);
    if (f.summary) L.push('', f.summary);
    L.push('', '## Gates', ...R.gates.map(g => `- [${g.status === 'pass' ? 'x' : ' '}] ${g.label} (${g.rule}): ${g.value} — ${g.status}`));
    L.push('', '## Killers', ...R.killers.map(k => `- ${k.status === 'fail' ? 'HIT' : k.status === 'pass' ? 'clear' : 'check'}: ${k.label}`));
    const p = R.plan && (R.plan.p || R.plan.c);
    if (p) L.push('', '## Trade plan', `Entry ${FM.rs(p.entry)} · stop ${FM.rs(p.stop)} · ` + p.targets.map((t, i) => `T${i + 1} ${FM.rs(t.p)} (${t.rr.toFixed(1)}R)`).join(' · ') + ` · qty ${p.qty}`);
    if (Array.isArray(f.risks)) L.push('', '## Risks', ...f.risks.map(r => typeof r === 'string' ? '- ' + r : `- ${r.risk} — watch: ${r.trigger || ''}`));
    try { const C = F.checklist(meta.goal, T, facts, R, { capital: meta.capital, riskPct: meta.riskPct, today: meta.at.slice(0, 10) }); if (C) { L.push('', '## ' + C.title); C.blocks.forEach(b => b.items.forEach(x => L.push('- [' + (x.ok === true ? 'x' : x.ok === false ? ' ' : '?') + '] ' + b.name + ': ' + x.label + (x.value ? ' (' + x.value + ')' : '')))); (C.screens || []).forEach(sc => { if (sc.ok !== undefined) L.push('- ' + sc.name + ': ' + (sc.ok === true ? 'passes' : sc.ok === false ? 'fails' : 'incomplete')); }); } } catch (e) { }
    if (current.kit) { const k = current.kit; L.push('', '## Full indicator toolkit (' + k.total + ' tools, ' + k.tf + ')'); k.groups.forEach(g => g.rows.forEach(r => L.push('- #' + r.n + ' ' + r.name + ': ' + r.read + ' — ' + r.sig))); }
    const more = moreFor(current, R, facts, { capital: meta.capital, riskPct: meta.riskPct, today: meta.at.slice(0, 10) });
    more.study.concat(more.tail).forEach(s => L.push(window.MORE.text(s)));
    L.push('', 'Educational analysis from the four-timeframe playbooks; not investment advice.', 'Created by YASH GROWTH LABS · LinkedIn: https://www.linkedin.com/in/yaashify · YouTube: https://youtube.com/@yashifyfinance');
    return L.join('\n');
  }
  async function copyText() {
    const t = asText();
    try { await navigator.clipboard.writeText(t); say('Report copied as text.', 'good'); }
    catch (e) { const ta = $('copybox'); ta.value = t; ta.hidden = false; ta.focus(); ta.select(); say('Copy blocked here — the text is selected below; press Ctrl/Cmd + C.', 'mid'); }
  }
  async function download() {
    if (!caps.downloads || !current) return;
    const css = document.getElementById('base-css').textContent + document.getElementById('rep-css').textContent;
    const body = $('report').innerHTML.replace(/<div class="acts">[\s\S]*?<\/div>/, '');
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc((current.facts && current.facts.company) || current.meta.sym)} — ${esc(F.GOALS[current.meta.goal].name)} report</title><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800&display=swap" rel="stylesheet"><style>${css}</style></head><body><main class="band">${body}</main></body></html>`;
    const fn = current.meta.sym.replace('.BSE', '') + ' ' + F.GOALS[current.meta.goal].name + ' report ' + current.T.date + '.html';
    try { await caps.downloads.save({ filename: fn, data: html }); say('Report saved.', 'good'); }
    catch (e) { if (e && e.code !== 'declined') say('Could not save the file (' + (e.code || 'error') + ').', 'bad'); }
  }

  drawHistory();
  const h0 = store.get('sr.hist.v1', []);
  if (h0.length) { $('sym').value = h0[0].meta.input; h0[0]._shown = 1; render(h0[0]); }
}
