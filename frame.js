/* The four-timeframe framework: technical snapshot, gates, kill-lists, scorecards,
   playbooks and verdicts, as written in the four volumes and the analyst's handbook. */
(function (root) {
  const I = root.IND || require('./ind.js');
  const PAT = root.PAT || require('./pat.js');
  const F = {};
  const isN = x => typeof x === 'number' && isFinite(x);
  const last = a => a[a.length - 1];
  const at = (a, k) => a[a.length - 1 - k];
  const pct = (a, b) => isN(a) && isN(b) && b ? (a / b - 1) * 100 : null;
  const r2 = x => isN(x) ? Math.round(x * 100) / 100 : null;

  // ============================================================ technical snapshot
  F.monthly = w => {
    const m = [];
    w.forEach(b => {
      const k = b.t.slice(0, 7), p = m[m.length - 1];
      if (p && p.k === k) { p.h = Math.max(p.h, b.h); p.l = Math.min(p.l, b.l); p.c = b.c; p.v += b.v; p.t = b.t; }
      else m.push({ k, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
    });
    return m;
  };

  F.tech = (d, w, nf) => {
    const T = {};
    const c = d.map(x => x.c), v = d.map(x => x.v), wc = w.map(x => x.c);
    const n = d.length, L = n - 1;
    T.date = d[L].t; T.price = c[L]; T.prev = c[L - 1];
    T.bars = n; T.weeks = w.length;
    T.ret = {
      d1: pct(c[L], c[L - 1]), w1: n > 5 ? pct(c[L], c[L - 5]) : null, m1: n > 21 ? pct(c[L], c[L - 21]) : null,
      m3: n > 63 ? pct(c[L], c[L - 63]) : (w.length > 13 ? pct(last(wc), at(wc, 13)) : null),
      m6: w.length > 26 ? pct(last(wc), at(wc, 26)) : null, y1: w.length > 52 ? pct(last(wc), at(wc, 52)) : null
    };
    const w52 = w.slice(-52);
    T.hi52 = Math.max(...w52.map(x => x.h), d[L].h); T.lo52 = Math.min(...w52.map(x => x.l), d[L].l);
    T.offHigh = (T.hi52 - T.price) / T.hi52 * 100; T.offLow = (T.price / T.lo52 - 1) * 100;
    T.hiAll = Math.max(...w.map(x => x.h));
    // moving averages (200-DMA is the 40-week average: daily history here is 100 sessions)
    const s20 = I.sma(c, 20), s50 = I.sma(c, 50), e9 = I.ema(c, 9), e20 = I.ema(c, 20), e21 = I.ema(c, 21), e50 = I.ema(c, 50);
    const w10 = I.sma(wc, 10), w40 = I.sma(wc, 40), w20e = I.ema(wc, 20), w200 = I.sma(wc, 200);
    T.sma20 = last(s20); T.sma50 = last(s50); T.ema9 = last(e9); T.ema20 = last(e20); T.ema21 = last(e21); T.ema50 = last(e50);
    T.sma50Prev = at(s50, 1);
    { const wk = t => Math.floor((Date.parse(t + 'T00:00:00Z') / 864e5 + 3) / 7);
      T.dma200Prev = w.length > 1 && L > 0 && wk(d[L - 1].t) === wk(d[L].t) ? last(w40) + (c[L - 1] - c[L]) / 40 : at(w40, 1); }
    T.sma50Rising = isN(at(s50, 5)) ? T.sma50 > at(s50, 5) : null;
    T.dma200 = last(w40); T.dma200Rising = isN(at(w40, 4)) ? T.dma200 > at(w40, 4) : null;
    T.wk10 = last(w10); T.wk20e = last(w20e); T.wk200 = last(w200);
    T.golden = isN(T.sma50) && isN(T.dma200) ? T.sma50 > T.dma200 : null;
    T.ext200 = pct(T.price, T.dma200);
    // weekly 10/40 cross in the last 8 weeks
    T.wkCross = null;
    for (let k = 0; k < 8; k++) {
      const a1 = at(w10, k), b1 = at(w40, k), a0 = at(w10, k + 1), b0 = at(w40, k + 1);
      if ([a1, b1, a0, b0].every(isN)) {
        if (a0 <= b0 && a1 > b1) { T.wkCross = { type: 'golden', weeksAgo: k }; break; }
        if (a0 >= b0 && a1 < b1) { T.wkCross = { type: 'death', weeksAgo: k }; break; }
      }
    }
    // momentum
    const rsi = I.rsi(c, 14), rsi9 = I.rsi(c, 9), wr = I.rsi(wc, 14);
    T.rsi = last(rsi); T.rsiPrev = at(rsi, 1); T.rsiUp = T.rsi > T.rsiPrev; T.rsi9 = last(rsi9); T.rsi9Up = last(rsi9) > at(rsi9, 1);
    T.wrsi = last(wr); T.wrsiUp = last(wr) > at(wr, 1);
    T.rsiMin5 = Math.min(...rsi.slice(-5).filter(isN));
    const m = I.macd(c), wm = I.macd(wc);
    T.macd = last(m.macd); T.macdSig = last(m.signal); T.macdHist = last(m.hist);
    T.macdCross = null;
    for (let k = 0; k < 3; k++) {
      const h1 = at(m.hist, k), h0 = at(m.hist, k + 1);
      if (isN(h1) && isN(h0)) { if (h0 <= 0 && h1 > 0) { T.macdCross = { type: 'bull', ago: k }; break; } if (h0 >= 0 && h1 < 0) { T.macdCross = { type: 'bear', ago: k }; break; } }
    }
    T.wmacd = last(wm.macd); T.wmacdSig = last(wm.signal); T.wmacdHist = last(wm.hist);
    const adx = I.adx(d, 14), wadx = I.adx(w, 14);
    T.adx = last(adx.adx); T.adxRising = T.adx > at(adx.adx, 3); T.pdi = last(adx.pdi); T.mdi = last(adx.mdi);
    T.wadx = last(wadx.adx); T.wadxRising = last(wadx.adx) > at(wadx.adx, 2); T.wpdi = last(wadx.pdi); T.wmdi = last(wadx.mdi);
    const st = I.supertrend(d, 10, 3), st7 = I.supertrend(d, 7, 3);
    T.st = last(st.line); T.stUp = last(st.dir) === 1; T.st7Up = last(st7.dir) === 1;
    T.stFlip = null; for (let k = 0; k < 5; k++) if (at(st.dir, k) !== at(st.dir, k + 1)) { T.stFlip = k; break; }
    const atr = I.atr(d, 14); T.atr = last(atr); T.atrPct = T.atr / T.price * 100;
    const watr = I.atr(w, 14); T.watr = last(watr);
    const bb = I.bollinger(c, 20, 2), kc = I.keltner(d, 20, 10, 2);
    T.bbUp = last(bb.up); T.bbMid = last(bb.mid); T.bbLo = last(bb.lo); T.bbW = last(bb.bw);
    T.bbPctB = (T.price - T.bbLo) / (T.bbUp - T.bbLo);
    T.squeeze = T.bbUp < last(kc.up) && T.bbLo > last(kc.lo);
    T.kcUp = last(kc.up); T.kcLo = last(kc.lo);
    const bwMin = Math.min(...bb.bw.slice(-60).filter(isN)); T.bbNarrowest = isN(T.bbW) && T.bbW <= bwMin * 1.1;
    // volume
    const v20 = I.sma(v, 20); T.vol = v[L]; T.vol20 = last(v20); T.volRatio = T.vol / T.vol20;
    T.vol1w = v.slice(-5).reduce((a, b) => a + b, 0) / 5; T.vol1m = v.slice(-21).reduce((a, b) => a + b, 0) / Math.min(21, n);
    const upDays = []; for (let k = L - 9; k <= L; k++) if (c[k] > c[k - 1]) upDays.push(v[k]);
    T.upVol = upDays.length ? upDays.reduce((a, b) => a + b, 0) / upDays.length : null; T.upVolAbove = isN(T.upVol) && T.upVol > T.vol20;
    const obv = I.obv(d), obvE = I.ema(obv, 20); T.obvUp = last(obv) > last(obvE) && last(obv) > at(obv, 5);
    T.obvDown = last(obv) < last(obvE) && last(obv) < at(obv, 5);
    const wobv = I.obv(w), wobvE = I.ema(wobv, 10); T.wobvUp = last(wobv) > last(wobvE) && last(wobv) > at(wobv, 4);
    const wv = w.map(x => x.v), wv20 = I.sma(wv, 20); const wUp = []; for (let k = w.length - 10; k < w.length; k++) if (k > 0 && wc[k] > wc[k - 1]) wUp.push(wv[k]);
    T.wUpVolAbove = wUp.length ? wUp.reduce((a, b) => a + b, 0) / wUp.length > last(wv20) : null;
    T.cmf = last(I.cmf(d, 20)); T.mfi = last(I.mfi(d, 14)); T.mfiPrev = at(I.mfi(d, 14), 1);
    // trend systems
    const dc20 = I.donchian(d, 20), dc55 = I.donchian(d, 55);
    T.dc20Hi = at(dc20.hi, 1); T.dc20Lo = at(dc20.lo, 1); T.dc55Hi = at(dc55.hi, 1); T.dc55Lo = at(dc55.lo, 1); T.dc20Mid = last(dc20.mid);
    T.dc20Break = T.price > T.dc20Hi ? 'up' : T.price < T.dc20Lo ? 'down' : null;
    T.dc55Break = isN(T.dc55Hi) ? (T.price > T.dc55Hi ? 'up' : T.price < T.dc55Lo ? 'down' : null) : null;
    const ar = I.aroon(d, 25); T.aroonUp = last(ar.up); T.aroonDn = last(ar.dn);
    const ich = I.ichimoku(d); T.tenkan = last(ich.tenkan); T.kijun = last(ich.kijun);
    const ca = last(ich.cloudA), cb = last(ich.cloudB);
    T.cloudTop = isN(ca) && isN(cb) ? Math.max(ca, cb) : null; T.cloudBot = isN(ca) && isN(cb) ? Math.min(ca, cb) : null;
    T.cloud = T.cloudTop === null ? null : T.price > T.cloudTop ? 'above' : T.price < T.cloudBot ? 'below' : 'inside';
    const tx = I.trix(c, 15, 9); T.trix = last(tx.trix); T.trixSig = last(tx.signal);
    T.gmma = I.gmma(c); T.impulse = I.elderImpulse(c); T.wimpulse = I.elderImpulse(wc);
    const sr = I.stochRsi(c); T.srK = last(sr.k); T.srD = last(sr.d); T.srKp = at(sr.k, 1); T.srDp = at(sr.d, 1);
    T.chop = last(I.chop(d, 14)); T.hv = I.hv(c, 20);
    // intraday momentum index (open-to-close strength), 14 sessions
    { let u = 0, dn = 0; for (let k = L - 13; k <= L; k++) { const x = d[k].c - d[k].o; if (x > 0) u += x; else dn -= x; } T.imi = u + dn ? 100 * u / (u + dn) : 50; }
    // anchored VWAP from the major low and major high of the window
    let loI = 0, hiI = 0; d.forEach((x, k) => { if (x.l < d[loI].l) loI = k; if (x.h > d[hiI].h) hiI = k; });
    T.avwapLow = I.avwap(d, loI); T.avwapLowDate = d[loI].t; T.avwapHigh = I.avwap(d, hiI); T.avwapHighDate = d[hiI].t;
    T.vp = I.volProfile(d.slice(-60));
    // pivots: next session from the last daily bar; weekly from the last complete week
    T.piv = I.pivots(d[L].h, d[L].l, d[L].c);
    T.pdh = d[L].h; T.pdl = d[L].l; T.pdc = d[L].c;
    const lastDay = new Date(T.date + 'T00:00:00Z').getUTCDay();
    const wComplete = w.length && w[w.length - 1].t === T.date ? lastDay === 5 : true;
    const wb = wComplete ? w[w.length - 1] : w[w.length - 2];
    T.wpiv = wb ? I.pivots(wb.h, wb.l, wb.c) : null;
    const widths = []; for (let k = Math.max(1, L - 19); k <= L; k++) widths.push(I.pivots(d[k].h, d[k].l, d[k].c).width);
    T.cprAvg = widths.reduce((a, b) => a + b, 0) / widths.length;
    T.cprType = T.piv.width < 0.6 * T.cprAvg ? 'narrow' : T.piv.width > 1.4 * T.cprAvg ? 'wide' : 'normal';
    // support / resistance
    const sw = I.swings(d, 3), wsw = I.swings(w.slice(-104), 2);
    const lv = [];
    sw.lo.forEach(x => lv.push({ p: x.p, src: 'swing low ' + x.t }));
    sw.hi.forEach(x => lv.push({ p: x.p, src: 'swing high ' + x.t }));
    wsw.lo.forEach(x => lv.push({ p: x.p, src: 'weekly low ' + x.t }));
    wsw.hi.forEach(x => lv.push({ p: x.p, src: 'weekly high ' + x.t }));
    [['50-DMA', T.sma50], ['200-DMA', T.dma200], ['EMA 21', T.ema21], ['52-week high', T.hi52], ['52-week low', T.lo52]].forEach(([s, p]) => { if (isN(p)) lv.push({ p, src: s }); });
    const merge = arr => { const o = []; arr.forEach(x => { const q = o.find(y => Math.abs(y.p - x.p) / x.p < 0.0075); if (q) { if (!q.src.includes(x.src)) q.src += ' · ' + x.src; } else o.push({ ...x }); }); return o; };
    T.supports = merge(lv.filter(x => x.p < T.price * 0.999).sort((a, b) => b.p - a.p)).slice(0, 4);
    T.resists = merge(lv.filter(x => x.p > T.price * 1.001).sort((a, b) => a.p - b.p)).slice(0, 4);
    T.low5 = Math.min(...d.slice(-5).map(x => x.l)); T.high5 = Math.max(...d.slice(-5).map(x => x.h));
    T.low10 = Math.min(...d.slice(-10).map(x => x.l));
    // darvas box: a fresh 20-session high that held for 3+ sessions
    T.darvas = null;
    for (let k = L - 3; k >= Math.max(20, L - 30); k--) {
      const prevHi = Math.max(...d.slice(k - 20, k).map(x => x.h));
      if (d[k].h > prevHi && d.slice(k + 1, k + 4).every(x => x.h <= d[k].h)) {
        const bot = Math.min(...d.slice(k + 1, k + 4).map(x => x.l));
        T.darvas = { top: d[k].h, bottom: bot, t: d[k].t, state: T.price > d[k].h ? 'breakout' : T.price < bot ? 'broken' : 'inside', near52: d[k].h >= 0.9 * T.hi52 };
        break;
      }
    }
    // weekly / long-horizon
    const k = I.kst(wc); T.kst = last(k.kst); T.kstSig = last(k.signal);
    const mo = F.monthly(w), mc = mo.map(x => x.c), cop = I.coppock(mc);
    T.coppock = last(cop); T.coppockRising = last(cop) > at(cop, 1);
    const ui = I.ulcer(wc, 14); T.ulcer = last(ui);
    T.reg = I.regChannel(wc, Math.min(104, wc.length));
    const np = I.nviPvi(w), nE = I.ema(np.nvi, 52), pE = I.ema(np.pvi, 52);
    T.nviAbove = last(np.nvi) > last(nE); T.pviAbove = last(np.pvi) > last(pE);
    // relative strength & regime vs the Nifty 50 (Nifty BeES ETF as the index proxy)
    T.nifty = null;
    if (nf && nf.length > 60) {
      const nc = nf.map(x => x.c), N = {};
      const n40 = I.sma(nc, 40), n10 = I.sma(nc, 10), nm = I.macd(nc), na = I.adx(nf, 14);
      N.price = last(nc); N.date = last(nf).t;
      N.above40 = N.price > last(n40); N.above10 = N.price > last(n10); N.sma40Rising = last(n40) > at(n40, 4); N.sma10Rising = last(n10) > at(n10, 2);
      N.golden = last(n10) > last(n40); N.wmacdUp = last(nm.macd) > last(nm.signal); N.wadx = last(na.adx);
      N.r1w = pct(last(nc), at(nc, 1)); N.r13 = pct(last(nc), at(nc, 13)); N.r26 = pct(last(nc), at(nc, 26)); N.r4 = pct(last(nc), at(nc, 4));
      const nmo = F.monthly(nf).map(x => x.c), ncop = I.coppock(nmo); N.coppock = last(ncop); N.coppockRising = last(ncop) > at(ncop, 1);
      N.ext200 = pct(N.price, last(n40));
      N.downtrend = !N.above40 && !N.sma40Rising;
      T.nifty = N;
      const map = new Map(nf.map(x => [x.t, x.c]));
      const al = w.filter(x => map.has(x.t)).map(x => ({ s: x.c, n: map.get(x.t) }));
      if (al.length > 30) {
        const rs = al.map(x => x.s / x.n), aS = al.map(x => x.s), aN = al.map(x => x.n);
        T.rs13 = pct(last(aS), at(aS, 13)) - pct(last(aN), at(aN, 13));
        T.rs26 = al.length > 27 ? pct(last(aS), at(aS, 26)) - pct(last(aN), at(aN, 26)) : null;
        T.rs1w = pct(last(aS), at(aS, 1)) - pct(last(aN), at(aN, 1));
        T.rsNearHigh = last(rs) >= 0.98 * Math.max(...rs.slice(-13));
        const ret = a => a.slice(1).map((x, i) => x / a[i] - 1);
        const rS = ret(aS.slice(-53)), rN = ret(aN.slice(-53));
        T.corr = I.corr(rS, rN);
      }
    }
    // candlestick patterns: daily and weekly
    T.patD = PAT.detect(d, 5);
    T.patW = PAT.detect(w, 3);
    return T;
  };

  // ============================================================ helpers for gates
  const S = { pass: 'pass', fail: 'fail', na: 'na', info: 'info', live: 'live' };
  const gate = (label, rule, value, ok, core) => ({ label, rule, value, status: ok === null || ok === undefined ? S.na : ok ? S.pass : S.fail, core: !!core });
  const kill = (label, value, hit, note) => ({ label, value, status: hit === null || hit === undefined ? S.na : hit ? S.fail : S.pass, note });
  const nz = (x, d) => Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x;
  const fmt = (x, d = 1, suf = '') => isN(x) ? nz(x, d).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: 0 }).replace(/^-/, '−') + suf : '—';
  const rs = x => isN(x) ? (x < 0 ? '−' : '') + '₹' + Math.abs(x).toLocaleString('en-IN', { maximumFractionDigits: Math.abs(x) >= 1000 ? 0 : 2, minimumFractionDigits: 0 }) : '—';
  const cr = x => isN(x) ? (x < 0 ? '−' : '') + '₹' + Math.round(Math.abs(x)).toLocaleString('en-IN') + ' cr' : '—';
  const lakh = x => isN(x) ? (x >= 1e7 ? (x / 1e7).toFixed(2) + ' cr' : (x / 1e5).toFixed(1) + ' lakh') + ' shares' : '—';
  F.fmt = { fmt, rs, cr, lakh, pct: x => isN(x) ? (nz(x, 1) > 0 ? '+' : nz(x, 1) < 0 ? '−' : '') + Math.abs(nz(x, 1)).toFixed(1) + '%' : '—' };
  const pp = F.fmt.pct;
  const daysBetween = (a, b) => (new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5;
  F.today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fin = f => f && ['bank', 'nbfc', 'insurer'].includes(f.type);

  // ============================================================ indicator readings (BUY / HOLD / SELL per the guides)
  const IND_ROWS = {
    dma200: T => ({ name: '200-DMA (≈ 40-week average)', read: rs(T.dma200) + ' · price ' + pp(T.ext200) + (T.dma200Rising ? ' · rising' : ' · falling'), sig: T.price > T.dma200 ? (T.dma200Rising ? 'BUY / HOLD' : 'HOLD') : 'SELL / AVOID' }),
    cross: T => ({ name: 'MA cross 50 / 200', read: rs(T.sma50) + ' vs ' + rs(T.dma200) + (T.wkCross ? ' · ' + T.wkCross.type + ' cross ' + T.wkCross.weeksAgo + ' wk ago' : ''), sig: T.golden === null ? '—' : T.golden ? 'HOLD (golden cross)' : 'SELL (death cross)' }),
    wmacd: T => ({ name: 'Weekly MACD (12,26,9)', read: fmt(T.wmacd, 2) + ' vs signal ' + fmt(T.wmacdSig, 2), sig: T.wmacd > T.wmacdSig ? (T.wmacd > 0 ? 'BUY / HOLD' : 'HOLD (below zero)') : 'SELL' }),
    wrsi: T => ({ name: 'Weekly RSI (14)', read: fmt(T.wrsi, 1) + (T.wrsiUp ? ' · turning up' : ' · turning down'), sig: T.wrsi < 40 ? 'WEAK' : T.wrsi > 75 ? 'STRETCHED' : 'HOLD' }),
    kst: T => ({ name: 'Pring\u2019s KST (weekly)', read: fmt(T.kst, 1) + ' vs signal ' + fmt(T.kstSig, 1), sig: !isN(T.kst) ? '—' : T.kst > T.kstSig ? (T.kst > 0 ? 'BUY / HOLD' : 'BUY') : 'SELL' }),
    coppock: T => ({ name: 'Coppock curve (Nifty, monthly)', read: T.nifty ? fmt(T.nifty.coppock, 1) + (T.nifty.coppockRising ? ' · rising' : ' · falling') : '—', sig: !T.nifty || !isN(T.nifty.coppock) ? '—' : T.nifty.coppockRising ? (T.nifty.coppock < 0 ? 'BUY (turn up below zero)' : 'HOLD') : 'LIGHTEN' }),
    w52: T => ({ name: '52-week high / low', read: rs(T.hi52) + ' / ' + rs(T.lo52) + ' · ' + fmt(T.offHigh, 1) + '% below high', sig: T.offHigh <= 5 ? 'BUY on breakout with volume' : T.offLow <= 10 ? 'AVOID (near low)' : 'HOLD' }),
    nvi: T => ({ name: 'NVI / PVI vs 1-year average', read: (T.nviAbove ? 'NVI above' : 'NVI below') + ' · ' + (T.pviAbove ? 'PVI above' : 'PVI below'), sig: T.nviAbove ? 'BUY / HOLD bias' : 'CAUTION' }),
    ulcer: T => ({ name: 'Ulcer index (weekly, 14)', read: fmt(T.ulcer, 1), sig: !isN(T.ulcer) ? '—' : T.ulcer < 5 ? 'Calm compounder' : T.ulcer > 10 ? 'Deep drawdowns — caution' : 'Moderate' }),
    val: T => ({ name: 'Valuation lines (2-yr regression)', read: T.reg ? 'z ' + fmt(T.reg.z, 2) + ' · band ' + rs(T.reg.lo) + '–' + rs(T.reg.up) : '—', sig: !T.reg ? '—' : T.reg.z < -1.5 ? 'BUY zone (lower line)' : T.reg.z > 1.5 ? 'SELL zone (upper line)' : 'HOLD (mid-channel)' }),
    corr: T => ({ name: 'Correlation with Nifty (52 wk)', read: fmt(T.corr, 2), sig: !isN(T.corr) ? '—' : T.corr > 0.7 ? 'Little diversification' : 'Adds diversification' }),
    rs: T => ({ name: 'Relative strength vs Nifty', read: '13 wk ' + pp(T.rs13) + ' · 26 wk ' + pp(T.rs26), sig: !isN(T.rs13) ? '—' : T.rs13 > 0 ? 'LEADER' : 'LAGGARD' }),
    gmma: T => ({ name: 'GMMA (3–15 vs 30–60 EMAs)', read: !T.gmma ? '—' : T.gmma.shortAbove ? 'short group above long' : T.gmma.shortBelow ? 'short group below long' : 'groups tangled', sig: !T.gmma ? '—' : T.gmma.shortAbove && T.gmma.longRising ? 'BUY / HOLD' : T.gmma.shortBelow ? 'SELL' : 'WAIT' }),
    ichi: T => ({ name: 'Ichimoku (9,26,52)', read: 'price ' + (T.cloud || '—') + ' cloud · tenkan ' + (T.tenkan > T.kijun ? 'above' : 'below') + ' kijun', sig: T.cloud === 'above' ? (T.tenkan > T.kijun ? 'BUY / HOLD' : 'HOLD') : T.cloud === 'below' ? 'SELL' : 'NO-TRADE ZONE' }),
    dmi: T => ({ name: 'ADX / DMI (14)', read: 'ADX ' + fmt(T.adx, 1) + (T.adxRising ? ' rising' : ' falling') + ' · +DI ' + fmt(T.pdi, 1) + ' / −DI ' + fmt(T.mdi, 1), sig: T.adx < 20 ? 'CHOP — skip trend signals' : T.pdi > T.mdi ? 'BUY (buyers in control)' : 'SELL (sellers in control)' }),
    aroon: T => ({ name: 'Aroon (25)', read: 'up ' + fmt(T.aroonUp, 0) + ' / down ' + fmt(T.aroonDn, 0), sig: T.aroonUp >= 70 && T.aroonUp > T.aroonDn ? 'BUY / HOLD' : T.aroonDn >= 70 && T.aroonDn > T.aroonUp ? 'SELL' : 'NO TREND' }),
    trix: T => ({ name: 'TRIX (15, 9)', read: fmt(T.trix, 3) + ' vs ' + fmt(T.trixSig, 3), sig: !isN(T.trixSig) ? '—' : T.trix > T.trixSig ? (T.trix > 0 ? 'BUY / HOLD' : 'BUY') : 'SELL' }),
    donch: T => ({ name: 'Donchian channel (20 / 55)', read: '20-day ' + rs(T.dc20Lo) + '–' + rs(T.dc20Hi) + (isN(T.dc55Hi) ? ' · 55-day high ' + rs(T.dc55Hi) : ''), sig: T.dc20Break === 'up' ? 'BUY (breakout)' : T.dc20Break === 'down' ? 'SELL (breakdown)' : T.price > T.dc20Mid ? 'HOLD (above mid)' : 'WEAK (below mid)' }),
    darvas: T => ({ name: 'Darvas box', read: T.darvas ? rs(T.darvas.bottom) + '–' + rs(T.darvas.top) + ' (' + T.darvas.state + ')' : 'no fresh box', sig: !T.darvas ? '—' : T.darvas.state === 'breakout' && T.darvas.near52 ? 'BUY' : T.darvas.state === 'broken' ? 'SELL' : 'WAIT' }),
    obv: T => ({ name: 'On-balance volume', read: T.obvUp ? 'rising, above its 20-EMA' : T.obvDown ? 'falling, below its 20-EMA' : 'flat', sig: T.obvUp ? 'BUY / HOLD' : T.obvDown ? 'SELL' : 'HOLD' }),
    cmf: T => ({ name: 'Chaikin money flow (20)', read: fmt(T.cmf, 2), sig: T.cmf > 0.1 ? 'BUY (strong inflow)' : T.cmf > 0 ? 'HOLD' : 'SELL (outflow)' }),
    avwap: T => ({ name: 'Anchored VWAP from ' + T.avwapLowDate + ' low', read: rs(T.avwapLow), sig: T.price > T.avwapLow ? 'HOLD (buyers in profit)' : 'SELL (lost the anchor)' }),
    impulse: T => ({ name: 'Elder impulse (daily / weekly)', read: (T.impulse || '—') + ' / ' + (T.wimpulse || '—'), sig: T.impulse === 'green' ? 'BUY / HOLD only' : T.impulse === 'red' ? 'SELL only' : 'STAND ASIDE' }),
    ema: T => ({ name: 'EMA 9 / 21 / 50', read: rs(T.ema9) + ' / ' + rs(T.ema21) + ' / ' + rs(T.ema50), sig: T.ema9 > T.ema21 && T.price > T.ema9 ? 'BUY / HOLD' : T.ema9 < T.ema21 ? 'SELL' : 'HOLD' }),
    macd: T => ({ name: 'MACD (12,26,9)', read: fmt(T.macd, 2) + ' vs ' + fmt(T.macdSig, 2) + (T.macdCross ? ' · ' + T.macdCross.type + ' cross ' + T.macdCross.ago + 'd ago' : ''), sig: T.macd > T.macdSig ? (T.macd > 0 ? 'BUY / HOLD' : 'BUY (below zero)') : 'SELL' }),
    st: T => ({ name: 'SuperTrend (10, 3)', read: rs(T.st) + (T.stUp ? ' · green' : ' · red') + (T.stFlip !== null ? ' · flipped ' + T.stFlip + 'd ago' : ''), sig: T.stUp ? 'BUY / HOLD' : 'SELL' }),
    rsi: T => ({ name: 'RSI (14)', read: fmt(T.rsi, 1) + (T.rsiUp ? ' · turning up' : ' · turning down'), sig: T.rsi <= 32 ? 'OVERSOLD — buy only on a reversal trigger' : T.rsi >= 72 ? 'SELL zone (overbought)' : T.rsi >= 40 ? 'HOLD (40–70)' : 'WEAK' }),
    bb: T => ({ name: 'Bollinger bands (20, 2)', read: rs(T.bbLo) + ' / ' + rs(T.bbMid) + ' / ' + rs(T.bbUp) + ' · %B ' + fmt(T.bbPctB, 2) + (T.squeeze ? ' · squeeze' : ''), sig: T.squeeze ? 'SQUEEZE — trade the break' : T.bbPctB > 0.95 ? (T.adx > 25 ? 'HOLD (band walk)' : 'SELL zone') : T.bbPctB < 0.05 ? (T.adx > 25 ? 'WEAK (band walk down)' : 'BUY zone') : 'HOLD' }),
    kc: T => ({ name: 'Keltner channel (20, 10, 2)', read: rs(T.kcLo) + '–' + rs(T.kcUp), sig: T.price > T.kcUp ? 'BUY (breakout)' : T.price < T.kcLo ? 'SELL' : 'HOLD' }),
    atr: T => ({ name: 'ATR (14)', read: rs(T.atr) + ' · ' + fmt(T.atrPct, 1) + '% of price', sig: 'Sets stop & size' }),
    vol: T => ({ name: 'Volume vs 20-day average', read: fmt(T.volRatio, 2) + '× · up-day avg ' + (T.upVolAbove ? 'above' : 'below') + ' average', sig: T.volRatio >= 1.5 ? 'CONFIRMS the move' : T.volRatio < 0.8 ? 'THIN — distrust breakouts' : 'NORMAL' }),
    mfi: T => ({ name: 'Money flow index (14)', read: fmt(T.mfi, 1), sig: T.mfi <= 20 ? (T.mfi > T.mfiPrev ? 'BUY (turning up from 20)' : 'OVERSOLD') : T.mfi >= 80 ? 'SELL zone' : 'HOLD' }),
    vp: T => ({ name: 'Volume profile (60 sessions)', read: T.vp ? 'POC ' + rs(T.vp.poc) + ' · value ' + rs(T.vp.val) + '–' + rs(T.vp.vah) : '—', sig: !T.vp ? '—' : T.price > T.vp.vah ? 'ABOVE VALUE' : T.price < T.vp.val ? 'BELOW VALUE' : 'INSIDE VALUE' }),
    chop: T => ({ name: 'Choppiness index (14)', read: fmt(T.chop, 1), sig: T.chop > 61.8 ? 'RANGE — stand aside / range-trade' : T.chop < 38.2 ? 'TRENDING' : 'MIXED' }),
    cpr: T => ({ name: 'Central pivot range (next session)', read: rs(T.piv.bc) + '–' + rs(T.piv.tc) + ' · width ' + fmt(T.piv.width, 2) + '% (' + T.cprType + ')', sig: T.cprType === 'narrow' ? 'TREND DAY likely' : T.cprType === 'wide' ? 'RANGE DAY likely' : 'NORMAL' }),
    piv: T => ({ name: 'Floor pivots (next session)', read: 'S1 ' + rs(T.piv.s1) + ' · P ' + rs(T.piv.p) + ' · R1 ' + rs(T.piv.r1), sig: T.price > T.piv.p ? 'Above pivot' : 'Below pivot' }),
    srsi: T => ({ name: 'Stochastic RSI (14,14,3,3)', read: 'K ' + fmt(T.srK, 0) + ' / D ' + fmt(T.srD, 0), sig: T.srKp < T.srDp && T.srK > T.srD && T.srK < 30 ? 'BUY (cross up from oversold)' : T.srKp > T.srDp && T.srK < T.srD && T.srK > 70 ? 'SELL (cross down from overbought)' : 'HOLD' }),
    imi: T => ({ name: 'Intraday momentum index (14)', read: fmt(T.imi, 0), sig: T.imi <= 30 ? (T.stUp ? 'BUY zone (uptrend)' : 'LOW — buy only in an uptrend') : T.imi >= 70 ? 'SELL zone' : 'MID' }),
    hv: T => ({ name: 'Historical volatility (20)', read: fmt(T.hv, 1) + '% a year', sig: 'Context for option premium' })
  };
  const rows = (T, keys) => keys.map(k => { try { return IND_ROWS[k](T); } catch (e) { return null; } }).filter(Boolean);
  // every reading of the snapshot, keyed, for the full-toolkit table (same numbers as the core table)
  F.indRows = T => { const o = {}; for (const k in IND_ROWS) { try { o[k] = IND_ROWS[k](T); } catch (e) { } } return o; };

  // ============================================================ shared trade maths
  const planTrade = (T, o) => {
    const entry = o.entry, stop = o.stop;
    const risk = entry - stop;
    if (!(risk > 0)) return null;
    const all = (o.targets || []).filter(x => isN(x.p) && x.p > entry * 1.002).sort((a, b) => a.p - b.p)
      .map(x => ({ ...x, rr: (x.p - entry) / risk }));
    const qtyRisk = Math.max(0, Math.floor(o.capital * o.riskPct / 100 / risk));
    const qtyCap = Math.floor(o.capital * 0.25 / entry);
    const capped = qtyRisk > qtyCap;
    const qty = capped ? qtyCap : qtyRisk;
    const best = all.find(x => x.rr >= 2) || null;
    const shown = all.slice(0, 3);
    if (best && !shown.includes(best)) shown.push(best);
    return {
      entry, stop, risk, riskPct: risk / entry * 100, targets: shown,
      rrOk: !!best, best, qty, qtyRisk, capped, value: qty * entry, valuePct: qty * entry / o.capital * 100, riskRs: qty * risk
    };
  };
  const resTargets = T => {
    const t = T.resists.map(x => ({ p: x.p, src: x.src }));
    if (T.wpiv) [['weekly R1', T.wpiv.r1], ['weekly R2', T.wpiv.r2]].forEach(([s, p]) => t.push({ p, src: s }));
    t.push({ p: T.bbUp, src: 'upper Bollinger band' });
    return t;
  };

  // ============================================================ LONG TERM (Volume 1 + handbook §40)
  F.longTerm = (T, Fc, opt) => {
    const f = Fc || {}, bank = fin(f);
    const gates = bank ? [
      gate('Market capitalisation', '> ₹500 cr', cr(f.mcapCr), isN(f.mcapCr) ? f.mcapCr > 500 : null, true),
      gate('Return on assets', f.type === 'bank' ? '> 1% (bank)' : '> 2% (NBFC)', fmt(f.roa, 2, '%'), isN(f.roa) ? f.roa > (f.type === 'bank' ? 1 : 2) : null, true),
      gate('Return on equity', '> 13–15%', fmt(f.roe, 1, '%'), isN(f.roe) ? f.roe > 13 : null, true),
      gate('Gross NPA', '< 3%', fmt(f.gnpa, 2, '%'), isN(f.gnpa) ? f.gnpa < 3 : null, true),
      gate('Net NPA', '< 1%', fmt(f.nnpa, 2, '%'), isN(f.nnpa) ? f.nnpa < 1 : null, true),
      gate('CASA ratio', f.type === 'bank' ? '> 35–40%' : 'n/a for NBFCs', f.type === 'bank' ? fmt(f.casa, 1, '%') : '—', f.type === 'bank' ? (isN(f.casa) ? f.casa > 35 : null) : null),
      gate('Profit growth 5Y', '> 12%', fmt(f.profitCagr5y, 1, '%'), isN(f.profitCagr5y) ? f.profitCagr5y > 12 : null),
      gate('Promoter holding', '> 40% (if promoter-led)', fmt(f.promoterPct, 1, '%'), isN(f.promoterPct) && f.promoterPct > 0 ? f.promoterPct > 40 : null),
      gate('Pledged percentage', '< 5%', fmt(f.pledgePct, 1, '%'), isN(f.pledgePct) ? f.pledgePct < 5 : null, true),
      gate('Price to book', '1–2.5× for quality franchises', fmt(f.pb, 2, '×'), isN(f.pb) ? f.pb <= 2.5 || (isN(f.pe5yMedian) && isN(f.pe) && f.pe <= f.pe5yMedian) : null)
    ] : [
      gate('Market capitalisation', '> ₹500 cr', cr(f.mcapCr), isN(f.mcapCr) ? f.mcapCr > 500 : null, true),
      gate('ROCE — latest and 5-yr average', '> 15% on both', fmt(f.roce, 1, '%') + ' / ' + fmt(f.roce5yAvg, 1, '%'), isN(f.roce) && isN(f.roce5yAvg) ? f.roce > 15 && f.roce5yAvg > 15 : isN(f.roce) && f.roce <= 15 ? false : null, true),
      gate('ROE', '> 15% sustained', fmt(f.roe, 1, '%') + (isN(f.roe5yAvg) ? ' (5-yr ' + fmt(f.roe5yAvg, 1, '%') + ')' : ''), isN(f.roe) ? f.roe > 15 && (!isN(f.roe5yAvg) || f.roe5yAvg > 15) : null, true),
      gate('Debt to equity', '< 0.5', fmt(f.de, 2), isN(f.de) ? f.de < 0.5 : null, true),
      gate('Interest coverage', '> 4×', isN(f.intCover) ? (f.intCover > 999 ? 'debt-free' : fmt(f.intCover, 1, '×')) : '—', isN(f.intCover) ? f.intCover > 4 : (isN(f.de) && f.de < 0.05 ? true : null), true),
      gate('Sales growth 5Y and 3Y', '5Y > 10%, 3Y > 8%', fmt(f.salesCagr5y, 1, '%') + ' / ' + fmt(f.salesCagr3y, 1, '%'), isN(f.salesCagr5y) && isN(f.salesCagr3y) ? f.salesCagr5y > 10 && f.salesCagr3y > 8 : null),
      gate('Profit growth 5Y', '> 12%', fmt(f.profitCagr5y, 1, '%'), isN(f.profitCagr5y) ? f.profitCagr5y > 12 : null),
      gate('EPS growth ≈ profit growth', 'within 2–3 pts', fmt(f.epsCagr5y, 1, '%') + ' vs ' + fmt(f.profitCagr5y, 1, '%'), isN(f.epsCagr5y) && isN(f.profitCagr5y) ? Math.abs(f.epsCagr5y - f.profitCagr5y) <= 3 : null),
      gate('Promoter holding', '> 40–45%', fmt(f.promoterPct, 1, '%'), isN(f.promoterPct) && f.promoterPct > 0 ? f.promoterPct > 40 : null, true),
      gate('Pledged percentage', '< 5%', fmt(f.pledgePct, 1, '%'), isN(f.pledgePct) ? f.pledgePct < 5 : null, true),
      gate('CFO vs PAT, 5-yr cumulative', 'CFO ≥ 80% of PAT', isN(f.cfoPat5y) ? fmt(f.cfoPat5y * 100, 0, '%') : '—', isN(f.cfoPat5y) ? f.cfoPat5y >= 0.8 : null, true),
      gate('Contingent liabilities', '< 25% of net worth', fmt(f.contingentPctNW, 1, '%'), isN(f.contingentPctNW) ? f.contingentPctNW < 25 : null),
      gate('Price to earnings', '< 40 and below own 5-yr median', fmt(f.pe, 1) + ' vs ' + fmt(f.pe5yMedian, 1), isN(f.pe) && isN(f.pe5yMedian) ? f.pe < 40 && f.pe <= f.pe5yMedian : isN(f.pe) && f.pe >= 40 ? false : null),
      gate('Working capital & debtor days', 'flat or improving', (isN(f.debtorDays) ? fmt(f.debtorDays, 0) + 'd vs 3-yr ' + fmt(f.debtorDays3yAvg, 0) + 'd' : '—') + (f.wcTrend ? ' · WC ' + f.wcTrend : ''), f.wcTrend ? f.wcTrend !== 'worsening' && (!isN(f.debtorDays) || !isN(f.debtorDays3yAvg) || f.debtorDays <= f.debtorDays3yAvg * 1.1) : (isN(f.debtorDays) && isN(f.debtorDays3yAvg) ? f.debtorDays <= f.debtorDays3yAvg * 1.1 : null))
    ];
    const killers = [
      kill('Cumulative 5-yr CFO < 60% of cumulative 5-yr PAT', isN(f.cfoPat5y) ? fmt(f.cfoPat5y * 100, 0, '%') : '—', bank ? null : isN(f.cfoPat5y) ? f.cfoPat5y < 0.6 : null, bank ? 'Not meaningful for lenders' : ''),
      kill('Pledged percentage > 20%', fmt(f.pledgePct, 1, '%'), isN(f.pledgePct) ? f.pledgePct > 20 : null),
      kill('Promoter stake falling while the stock is heavily promoted', isN(f.promoterChg1y) ? pp(f.promoterChg1y) + ' pts in 1 yr' : '—', typeof f.promoterSellingHype === 'boolean' ? f.promoterSellingHype : null),
      kill('Contingent liabilities > 50% of net worth', fmt(f.contingentPctNW, 1, '%'), isN(f.contingentPctNW) ? f.contingentPctNW > 50 : null),
      kill('Auditor resignation, qualified opinion or bloated non-audit fees', f.auditorNote || (f.auditorFlag === false ? 'clean' : '—'), typeof f.auditorFlag === 'boolean' ? f.auditorFlag : null),
      kill('Debtor days > 30% above own 3-yr average', isN(f.debtorDays) ? fmt(f.debtorDays, 0) + 'd vs ' + fmt(f.debtorDays3yAvg, 0) + 'd' : '—', bank ? null : isN(f.debtorDays) && isN(f.debtorDays3yAvg) ? f.debtorDays > 1.3 * f.debtorDays3yAvg : null),
      kill('Effective tax rate persistently < 15% with no stated exemption', fmt(f.taxRate, 1, '%') + (f.taxExemption ? ' · ' + f.taxExemption : ''), isN(f.taxRate) ? f.taxRate < 15 && !f.taxExemption : null),
      kill('Serial dilution — share count rising while EPS lags profit', isN(f.sharesChg5yPct) ? pp(f.sharesChg5yPct) + ' shares in 5 yrs' : '—', isN(f.sharesChg5yPct) ? f.sharesChg5yPct > 10 && isN(f.epsCagr5y) && isN(f.profitCagr5y) && f.profitCagr5y - f.epsCagr5y > 3 : null)
    ];
    // Handbook long-term scorecard (100)
    const bs = f.blockScores || {};
    const clamp = (x, m) => isN(x) ? Math.max(0, Math.min(m, Math.round(x))) : null;
    let fs = null, ret = null;
    if (bank) {
      if (isN(f.gnpa) || isN(f.nnpa) || isN(f.car)) fs = (isN(f.nnpa) ? (f.nnpa < 0.6 ? 6 : f.nnpa <= 1 ? 4 : f.nnpa <= 2 ? 2 : 0) : 0) + (isN(f.gnpa) ? (f.gnpa < 2 ? 5 : f.gnpa <= 3 ? 3 : 0) : 0) + (isN(f.car) ? (f.car >= 16 ? 4 : f.car >= 13 ? 2 : 0) : 0);
      if (isN(f.roa) && isN(f.roe)) ret = f.roa > 1.5 && f.roe > 15 ? 15 : f.roa > 1 && f.roe > 13 ? 11 : f.roa > 0.7 ? 6 : 2;
    } else {
      if (isN(f.de) || isN(f.cfoPat5y)) fs = (isN(f.de) ? (f.de < 0.3 ? 6 : f.de <= 1 ? 3 : 0) : 0) + (isN(f.cfoPat5y) ? (f.cfoPat5y >= 1 ? 6 : f.cfoPat5y >= 0.8 ? 4 : f.cfoPat5y >= 0.6 ? 2 : 0) : 0) + (isN(f.intCover) ? (f.intCover > 6 ? 3 : f.intCover >= 3 ? 2 : 0) : (isN(f.de) && f.de < 0.05 ? 3 : 0));
      const ro = isN(f.roce5yAvg) ? f.roce5yAvg : f.roce;
      if (isN(ro) && isN(f.roe)) ret = ro > 15 && f.roe > 15 ? (ro > 20 ? 15 : 13) : (ro > 15 || f.roe > 15) && Math.min(ro, f.roe) > 12 ? 10 : Math.min(ro, f.roe) > 10 ? 5 : 0;
    }
    const blocks = [
      { k: 'Business and moat', max: 20, v: clamp(bs.moat, 20), why: bs.why && bs.why.moat, src: 'research' },
      { k: 'Management and governance', max: 20, v: clamp(bs.mgmt, 20), why: bs.why && bs.why.mgmt, src: 'research' },
      { k: 'Financial strength', max: 15, v: fs, why: bank ? 'Asset quality (GNPA, NNPA) and capital adequacy' : 'Debt to equity, 5-yr cash conversion, interest cover', src: 'rule' },
      { k: 'Returns', max: 15, v: ret, why: bank ? 'ROA and ROE through the cycle' : 'ROCE and ROE above 15% through the cycle', src: 'rule' },
      { k: 'Growth runway', max: 15, v: clamp(bs.growth, 15), why: bs.why && bs.why.growth, src: 'research' },
      { k: 'Valuation', max: 15, v: clamp(bs.valuation, 15), why: bs.why && bs.why.valuation, src: 'research' }
    ];
    const known = blocks.filter(b => isN(b.v));
    const total = known.length === blocks.length ? blocks.reduce((a, b) => a + b.v, 0) : null;
    const valB = blocks[5].v;
    let band = null;
    if (isN(total)) band = total >= 80 ? (isN(valB) && valB >= 9 ? 'Buy' : 'Accumulate') : total >= 65 ? 'Accumulate' : total >= 50 ? 'Hold' : 'Avoid';
    // expected return from scenarios
    const va = f.valuation || {};
    let ev = null, er = null;
    const sc = ['bear', 'base', 'bull'].map(k => va[k]).filter(x => x && isN(x.value) && isN(x.prob));
    if (sc.length === 3) {
      const ps = sc.reduce((a, x) => a + x.prob, 0) || 1;
      ev = sc.reduce((a, x) => a + x.value * x.prob, 0) / ps;
      er = (ev / T.price - 1) * 100 + (isN(f.divYield) ? f.divYield : 0);
    }
    const erBand = !isN(er) ? null : er > 20 ? 'Buy' : er >= 10 ? 'Accumulate' : er >= 0 ? 'Hold' : er >= -10 ? 'Reduce' : 'Sell';
    // long-term master scorecard (weekly tools)
    const sup = T.supports.find(x => x.p < T.price);
    const ms = [
      ['Price is above the 200-DMA (master long-term trend line)', T.price > T.dma200],
      ['50-DMA is above 200-DMA — golden cross intact', T.golden],
      ['ADX (weekly) is above 20 and rising', T.wadx > 20 && T.wadxRising],
      ['Weekly MACD is above its signal line', T.wmacd > T.wmacdSig],
      ['Weekly RSI is between 40 and 70 and turning up', T.wrsi >= 40 && T.wrsi <= 70 && T.wrsiUp],
      ['Volume on up-weeks is above the 20-week average', T.wUpVolAbove],
      ['OBV (weekly) is rising — genuine accumulation', T.wobvUp],
      ['Broad market healthy (Nifty above its 200-DMA; breadth proxy)', T.nifty ? T.nifty.above40 : null],
      ['Stock is outperforming the Nifty (26 weeks)', isN(T.rs26) ? T.rs26 > 0 : null],
      ['A clear support level is near (within 10%) — stop is logical', sup ? (T.price - sup.p) / T.price <= 0.10 : false]
    ].map(([label, ok]) => ({ label, ok }));
    const msScore = ms.filter(x => x.ok === true).length;
    // Playbook A
    const pa = [
      ['Check the market', 'Nifty above its 200-DMA and the monthly Coppock rising', T.nifty ? T.nifty.above40 && T.nifty.coppockRising : null, T.nifty ? (T.nifty.above40 ? 'Nifty above 200-DMA' : 'Nifty below 200-DMA') + ' · Coppock ' + (T.nifty.coppockRising ? 'rising' : 'falling') : 'Nifty data unavailable'],
      ['Pick leaders', 'Above own 200-DMA, near 52-week highs, outperforming the Nifty', T.price > T.dma200 && T.offHigh <= 15 && (T.rs26 || 0) > 0, pp(T.ext200) + ' vs 200-DMA · ' + fmt(T.offHigh, 1) + '% off high · RS ' + pp(T.rs26)],
      ['Confirm big money', 'OBV rising and weekly MACD above zero', T.wobvUp && T.wmacd > 0, 'OBV ' + (T.wobvUp ? 'rising' : 'not rising') + ' · weekly MACD ' + fmt(T.wmacd, 1)],
      ['Time the entry', 'Pullback to the rising 50-DMA / 20-week EMA while weekly RSI holds above 40', Math.abs(T.price / T.sma50 - 1) <= 0.03 || Math.abs(T.price / T.wk20e - 1) <= 0.03 ? T.wrsi > 40 : false, 'price ' + pp(pct(T.price, T.sma50)) + ' vs 50-DMA · weekly RSI ' + fmt(T.wrsi, 0)],
      ['Risk', 'Stop = weekly close below the 200-DMA or the major swing low', true, '200-DMA ' + rs(T.dma200) + (sup ? ' · support ' + rs(sup.p) : '')]
    ].map(([step, rule, ok, read]) => ({ step, rule, ok, read }));
    const tSignal = T.price > T.dma200 && T.wmacd > 0 && pa[3].ok ? 'BUY' : T.price > T.dma200 ? 'HOLD' : 'SELL / AVOID';
    // verdict
    const kills = killers.filter(k => k.status === 'fail');
    const gFail = gates.filter(g => g.status === 'fail'), gNa = gates.filter(g => g.status === 'na'), gPass = gates.filter(g => g.status === 'pass');
    const order = ['Sell', 'Reduce', 'Avoid', 'Hold', 'Accumulate', 'Buy'];
    const rating = band && erBand ? order[Math.min(order.indexOf(band), order.indexOf(erBand))] : band || erBand;
    let label, tone, why = [];
    if (kills.length) { label = 'Reject'; tone = 'bad'; why.push(kills.length + ' forensic kill-list trigger' + (kills.length > 1 ? 's' : '') + ' — any one fail rejects the stock'); }
    else if (gFail.length) { label = 'Not shortlisted'; tone = 'bad'; why.push(gPass.length + ' of ' + gates.length + ' must-pass gates cleared; the volume demands all of them'); }
    else { label = rating || 'Research incomplete'; tone = ['Buy', 'Accumulate'].includes(label) ? 'good' : label === 'Hold' ? 'mid' : 'bad'; if (gNa.length) why.push(gNa.length + ' gate' + (gNa.length > 1 ? 's' : '') + ' could not be checked — verify before acting'); }
    if (isN(total)) why.push('Scorecard ' + total + '/100 → ' + band + (band === 'Accumulate' && total >= 80 ? ' (valuation block below 9)' : ''));
    if (isN(er)) why.push('Expected 12-month return ' + pp(er) + ' → ' + erBand);
    why.push('Entry timing (Playbook A): ' + tSignal + ' · master scorecard ' + msScore + '/10');
    // investing plan
    const buyFull = isN(ev) ? ev / 1.2 : null, buyAcc = isN(ev) ? ev / 1.1 : null;
    const small = isN(f.mcapCr) && f.mcapCr < 20000;
    const maxPct = small ? 4 : 8;
    const plan = {
      kind: 'invest', ev, er, buyFull, buyAcc, maxPct, small,
      amount: opt.capital * maxPct / 100,
      tranches: [['40%', 'Thesis complete and price within your buy zone'], ['30%', 'Next results confirm the thesis'], ['30%', 'A dip with the thesis intact, or a fresh breakout']],
      review: T.dma200, support: sup ? sup.p : null
    };
    const ind = rows(T, ['dma200', 'cross', 'wmacd', 'wrsi', 'kst', 'coppock', 'w52', 'rs', 'nvi', 'ulcer', 'val', 'corr']);
    const pats = { tf: 'weekly', list: T.patW, primary: [32, 33, 34, 40, 44, 45, 46, 66, 70, 71, 72] };
    return { goal: 'lt', gates, killers, blocks, total, band, er, erBand, ev, ms, msScore, playbook: { name: 'Playbook A — long-term investing (1–5+ yrs)', steps: pa, signal: tSignal }, verdict: { label, tone, why }, plan, ind, pats };
  };

  // ============================================================ SHORT TERM (Volume 2)
  F.shortTerm = (T, Fc, opt) => {
    const f = Fc || {}, q = f.q || {};
    const today = opt.today || F.today();
    const lastRes = f.lastResult && f.lastResult.date, nextRes = f.nextResultDate;
    const dLast = lastRes ? daysBetween(lastRes, today) : null, dNext = nextRes ? daysBetween(today, nextRes) : null;
    const gates = [
      gate('Market capitalisation', '> ₹1,000 cr', cr(f.mcapCr), isN(f.mcapCr) ? f.mcapCr > 1000 : null, true),
      gate('Universe hygiene', 'not SME · price > ₹20', (f.isSME ? 'SME' : 'main board') + ' · ' + rs(T.price), f.isSME === true ? false : T.price > 20),
      gate('YoY quarterly sales growth', '> 15%', fmt(q.salesYoY, 1, '%'), isN(q.salesYoY) ? q.salesYoY > 15 : null, true),
      gate('YoY quarterly profit growth', '> 20%', fmt(q.patYoY, 1, '%'), isN(q.patYoY) ? q.patYoY > 20 : null, true),
      gate('OPM latest quarter', '≥ preceding quarter and ≥ year-ago quarter', fmt(q.opm, 1, '%') + ' vs ' + fmt(q.opmPrevQ, 1, '%') + ' / ' + fmt(q.opmYearAgoQ, 1, '%'), isN(q.opm) && isN(q.opmPrevQ) && isN(q.opmYearAgoQ) ? q.opm >= q.opmPrevQ && q.opm >= q.opmYearAgoQ : null, true),
      gate('Price vs 200-DMA', 'price > 200-DMA', rs(T.price) + ' vs ' + rs(T.dma200), isN(T.dma200) ? T.price > T.dma200 : null, true),
      gate('Medium-term tape', '3-month return > 0', pp(T.ret.m3), isN(T.ret.m3) ? T.ret.m3 > 0 : null),
      gate('Distance from high', 'down from 52-week high < 20%', fmt(T.offHigh, 1, '%'), T.offHigh < 20),
      gate('Pledged percentage', '< 10%', fmt(f.pledgePct, 1, '%'), isN(f.pledgePct) ? f.pledgePct < 10 : null, true),
      gate('Institutional direction', 'FII change ≥ 0 and DII change ≥ 0', pp(f.fiiChgQ) + ' / ' + pp(f.diiChgQ), isN(f.fiiChgQ) && isN(f.diiChgQ) ? f.fiiChgQ >= 0 && f.diiChgQ >= 0 : null),
      gate('Result freshness', 'recent result; next result not within 2 days', (lastRes ? 'last ' + lastRes : '—') + (nextRes ? ' · next ' + nextRes : ''), isN(dLast) ? dLast <= 120 && !(isN(dNext) && dNext >= 0 && dNext <= 2) : null),
      gate('Growth authenticity', '2-yr stack confirms; growth is operating', (isN(q.sales2yStack) ? '2-yr ' + pp(q.sales2yStack) : '—') + (isN(q.otherIncomePctPbt) ? ' · other income ' + fmt(q.otherIncomePctPbt, 0, '% of PBT') : ''), isN(q.sales2yStack) ? q.sales2yStack > 15 && q.oneOffs !== true : (q.oneOffs === true ? false : null))
    ];
    const killers = [
      kill('Profit growth from other income, tax write-backs or one-offs', q.oneOffNote || (q.oneOffs === false ? 'operating' : '—'), typeof q.oneOffs === 'boolean' ? q.oneOffs : null),
      kill('Growth off a collapsed base (2-yr stack flat)', isN(q.sales2yStack) ? pp(q.sales2yStack) + ' vs 2 yrs ago' : '—', isN(q.sales2yStack) ? q.sales2yStack < 5 : null),
      kill('OPM gain from a discount war or raw-material windfall already reversing', '', typeof q.marginWindfall === 'boolean' ? q.marginWindfall : null),
      kill('Entering 1–2 days before a scheduled result', nextRes || 'no date announced', isN(dNext) ? dNext >= 0 && dNext <= 2 : false),
      kill('Stale results — latest filing more than 2 quarters old', lastRes || '—', isN(dLast) ? dLast > 200 : null),
      kill('Pledged percentage > 10% or rising', fmt(f.pledgePct, 1, '%') + (f.pledgeRising ? ' · rising' : ''), isN(f.pledgePct) ? f.pledgePct > 10 || f.pledgeRising === true : null),
      kill('FII and DII both reducing while price rises', pp(f.fiiChgQ) + ' / ' + pp(f.diiChgQ), isN(f.fiiChgQ) && isN(f.diiChgQ) ? f.fiiChgQ < 0 && f.diiChgQ < 0 && (T.ret.m3 || 0) > 0 : null),
      kill('Equity capital rising mid-year (warrants / QIP)', '', typeof q.dilutionThisYear === 'boolean' ? q.dilutionThisYear : null),
      kill('Momentum streak broken — latest quarter missed on sales or OPM', '', typeof q.streakBroken === 'boolean' ? q.streakBroken : null)
    ];
    const ms = F.master(T, 'daily');
    const msScore = ms.filter(x => x.ok === true).length;
    const bullCandle = T.patD.some(p => p.ago <= 2 && p.bias === 'bull' && (p.kind === 'reversal'));
    const pbB = [
      ['Regime', 'Nifty above its 200-DMA, not in a confirmed downtrend', T.nifty ? T.nifty.above40 && !T.nifty.downtrend : null],
      ['Trend', 'Above both the 50-DMA and 200-DMA with the 50 above the 200', T.price > T.sma50 && T.price > T.dma200 && T.golden],
      ['Strength', 'ADX above 20 and weekly MACD positive', T.adx > 20 && T.wmacd > 0],
      ['Entry', 'Pullback to the 50-DMA or the anchored VWAP; RSI bouncing from 40–50', (Math.abs(T.price / T.sma50 - 1) <= 0.03 || Math.abs(T.price / T.avwapLow - 1) <= 0.03) && T.rsiMin5 <= 52 && T.rsi >= 38 && T.rsiUp],
      ['Risk', 'Initial stop below the 200-DMA or the AVWAP; trail the 50-DMA', true]
    ].map(([step, rule, ok]) => ({ step, rule, ok }));
    const pbC = [
      ['Trend', 'Price above EMA20 and EMA50, SuperTrend (10,3) green, ADX above 20', T.price > T.ema20 && T.price > T.ema50 && T.stUp && T.adx > 20],
      ['Setup', 'Pullback to EMA20 or the Bollinger mid-line, or a squeeze about to break', Math.abs(T.price - T.ema20) <= T.atr || Math.abs(T.price - T.bbMid) <= T.atr || T.squeeze],
      ['Trigger', 'Bullish reversal candle, RSI turning up from ~45–50, above-average volume', bullCandle && T.rsiUp && T.rsiMin5 <= 55 && T.volRatio >= 1],
      ['Risk', 'Stop below the swing low or 2× ATR; first target 2–3× risk or the upper band', true],
      ['Manage', 'Trail with EMA20 or SuperTrend; book part profit at targets', true]
    ].map(([step, rule, ok]) => ({ step, rule, ok }));
    // plans
    const entryC = Math.max(T.price, Math.min(T.pdh, T.price * 1.02)) * 1.001;
    const stopC = Math.max(T.low10 - 0.1 * T.atr, entryC - 2 * T.atr);
    const planC = planTrade(T, { entry: entryC, stop: Math.min(stopC, entryC - 0.75 * T.atr), capital: opt.capital, riskPct: opt.riskPct, targets: resTargets(T) });
    const stopB = [T.dma200, T.avwapLow].filter(x => isN(x) && x < T.price).sort((a, b) => b - a)[0];
    const planB = stopB ? planTrade(T, { entry: T.price, stop: stopB * 0.99, capital: opt.capital, riskPct: opt.riskPct, targets: resTargets(T).concat([{ p: T.price * 1.25, src: '+25% (1-yr core aim)' }]) }) : null;
    const kills = killers.filter(k => k.status === 'fail'), gFail = gates.filter(g => g.status === 'fail'), gNa = gates.filter(g => g.status === 'na');
    let label, tone, why = [];
    if (kills.length) { label = 'Reject'; tone = 'bad'; why.push(kills.length + ' result-season killer' + (kills.length > 1 ? 's' : '') + ' — any one rejects the setup'); }
    else if (gFail.length) { label = 'Not a candidate'; tone = 'bad'; why.push((gates.length - gFail.length - gNa.length) + ' of ' + gates.length + ' gates pass; every gate must pass before a positional entry'); }
    else if (pbC.slice(0, 3).every(x => x.ok) || pbB.slice(0, 4).every(x => x.ok)) { label = 'Candidate — entry zone'; tone = 'good'; why.push('Gates clear and a playbook entry condition is live'); }
    else { label = 'Candidate — wait for pullback'; tone = 'mid'; why.push('Gates clear; wait for the pullback to the 50-DMA / EMA20 to come to you'); }
    if (gNa.length && !kills.length) why.push(gNa.length + ' gate' + (gNa.length > 1 ? 's' : '') + ' could not be checked — verify before acting');
    why.push('Master scorecard ' + msScore + '/10' + (msScore >= 8 ? ' → full planned size' : msScore >= 5 ? ' → half size or wait' : ' → skip'));
    if (isN(dNext) && dNext >= 0 && dNext <= 21) why.push('Results due ' + nextRes + ' — never initiate 1–2 days before');
    const ind = rows(T, ['gmma', 'ichi', 'dmi', 'aroon', 'trix', 'donch', 'darvas', 'obv', 'cmf', 'avwap', 'impulse', 'dma200', 'rs']);
    const pats = { tf: 'daily', list: T.patD, primary: [22, 30, 37, 38, 39, 41, 42, 47, 49, 50, 51, 52, 53, 54, 58, 61, 64, 65, 67, 68, 69, 73, 74, 75, 80, 81] };
    return { goal: 'st', gates, killers, ms, msScore, playbooks: [{ name: 'Playbook B — the one-year core holding', steps: pbB }, { name: 'Playbook C — a few weeks to 3 months', steps: pbC }], verdict: { label, tone, why }, plan: { kind: 'positional', b: planB, c: planC }, ind, pats, dNext };
  };

  // master scorecard (Volume 3 §10) on daily tools
  F.master = (T, mode) => {
    const sup = T.supports[0];
    return [
      ['Price is above its long trend line (200-DMA)', T.price > T.dma200, 'Trend'],
      ['Short trend is up (at least two of: 50-DMA rising, EMA9 above EMA21, SuperTrend green)', [T.sma50Rising, T.ema9 > T.ema21, T.stUp].filter(Boolean).length >= 2, 'Trend'],
      ['ADX is above 20 and rising', T.adx > 20 && T.adxRising, 'Strength'],
      ['MACD is above its signal line' + (T.macd > 0 ? ' (and above zero)' : ''), T.macd > T.macdSig, 'Momentum'],
      ['RSI is between 40 and 70 and turning up', T.rsi >= 40 && T.rsi <= 70 && T.rsiUp, 'Momentum'],
      ['Volume on up-days is above the 20-day average', T.upVolAbove, 'Volume'],
      ['OBV is rising — genuine accumulation', T.obvUp, 'Volume'],
      ['Price is above the key pivot (weekly pivot point)', T.wpiv ? T.price > T.wpiv.p : null, 'Money flow'],
      ['Stock is stronger than the Nifty (13 weeks)', isN(T.rs13) ? T.rs13 > 0 : null, 'Breadth'],
      ['A clear support level is near (within 6%), so the stop is tight', sup ? (T.price - sup.p) / T.price <= 0.06 : false, 'Risk']
    ].map(([label, ok, fam]) => ({ label, ok, fam }));
  };

  // ============================================================ SWING (Volume 3 + handbook §39)
  F.swing = (T, Fc, opt) => {
    const f = Fc || {};
    const today = opt.today || F.today();
    const nextRes = f.nextResultDate, dNext = nextRes ? daysBetween(today, nextRes) : null;
    const pullback = T.rsi >= 40 && T.rsi <= 60 && (Math.abs(T.price - T.ema21) <= 1.5 * T.atr || Math.abs(T.price - T.bbMid) <= 1.5 * T.atr || (T.supports[0] && T.price - T.supports[0].p <= 1.5 * T.atr));
    const breakout = (T.offHigh <= 5 || T.dc20Break === 'up') && T.volRatio >= 1.5;
    const setup = breakout ? 'breakout' : pullback ? 'pullback' : null;
    const eventInWindow = isN(dNext) && dNext >= 0 && dNext <= 21 ? nextRes : (f.eventInWindow || '');
    // Playbook D trade plan
    const entry = (T.pdh - T.price) / T.price <= 0.02 ? Math.max(T.price, T.pdh) * 1.001 : T.price * 1.001;
    let stop = Math.max(T.low5 - 0.1 * T.atr, entry - 1.5 * T.atr);
    if (entry - stop < 0.5 * T.atr) stop = entry - T.atr;
    const plan = planTrade(T, { entry, stop, capital: opt.capital, riskPct: opt.riskPct, targets: resTargets(T) });
    const gates = [
      gate('Market capitalisation', '> ₹2,000 cr', cr(f.mcapCr), isN(f.mcapCr) ? f.mcapCr > 2000 : null, true),
      gate('Liquidity floor', '1-month average volume > 5 lakh shares', isN(f.avgVol1mNse) ? lakh(f.avgVol1mNse) + ' (NSE)' : 'NSE volume not found', isN(f.avgVol1mNse) ? f.avgVol1mNse > 5e5 : null, true),
      gate('Universe hygiene', 'not SME · price > ₹20', (f.isSME ? 'SME' : 'main board') + ' · ' + rs(T.price), f.isSME === true ? false : T.price > 20),
      gate('Trend gate (longs)', 'price > 50-DMA and 50-DMA > 200-DMA', rs(T.price) + ' · ' + rs(T.sma50) + ' · ' + rs(T.dma200), isN(T.sma50) && isN(T.dma200) ? T.price > T.sma50 && T.sma50 > T.dma200 : null, true),
      gate('Medium-term tape', '6-month return > 0', pp(T.ret.m6), isN(T.ret.m6) ? T.ret.m6 > 0 : null),
      gate('Pledge', '< 10%', fmt(f.pledgePct, 1, '%'), isN(f.pledgePct) ? f.pledgePct < 10 : null, true),
      gate('Entry zone (pullback play)', 'RSI between 40 and 60', 'RSI ' + fmt(T.rsi, 1), setup === 'breakout' ? null : T.rsi >= 40 && T.rsi <= 60),
      gate('Volume confirmation (breakout play)', 'volume > 1.5–2× the 1-month average', fmt(T.volRatio, 2) + '×', setup === 'pullback' ? null : T.volRatio >= 1.5, true),
      gate('Extension check', 'price not 25%+ above the 200-DMA', pp(T.ext200), isN(T.ext200) ? T.ext200 < 25 : null),
      gate('Event calendar', 'no result / RBI / budget event inside the holding window', eventInWindow || 'none found in 3 weeks', !eventInWindow),
      gate('Reward : risk', '≥ 2:1 to a logical target', plan && plan.best ? fmt(plan.best.rr, 1) + ':1 to ' + rs(plan.best.p) : plan && plan.targets[0] ? fmt(plan.targets[0].rr, 1) + ':1 to ' + rs(plan.targets[0].p) : 'no target above', plan ? plan.rrOk : false, true)
    ];
    if (!setup) { gates[6].status = 'fail'; gates[6].value += ' · no pullback or breakout setup'; }
    const killers = [
      kill('No written stop-loss placed with the entry', 'plan stop ' + (plan ? rs(plan.stop) : '—'), false, 'Place the stop with the order'),
      kill('Setup against the 200-DMA trend', rs(T.price) + ' vs ' + rs(T.dma200), isN(T.dma200) ? T.price < T.dma200 : null),
      kill('Breakout candle on below-average volume', fmt(T.volRatio, 2) + '× average', setup === 'breakout' || T.dc20Break === 'up' ? T.volRatio < 1 : false),
      kill('Illiquid — 1-month average volume below 5 lakh shares', isN(f.avgVol1mNse) ? lakh(f.avgVol1mNse) : '—', isN(f.avgVol1mNse) ? f.avgVol1mNse < 5e5 : null),
      kill('Reward : risk below 2:1', plan && plan.best ? fmt(plan.best.rr, 1) + ':1' : 'under 2:1', plan ? !plan.rrOk : true),
      kill('Holding into a known binary event without a written plan', eventInWindow || 'none', !!eventInWindow),
      kill('Chasing a +10–12% day or a gap-up open', pp(T.ret.d1), isN(T.ret.d1) ? T.ret.d1 >= 10 : null),
      kill('More than 4–6 open positions', 'your book', null, 'Check your own open positions'),
      kill('Averaging a losing swing trade', 'rule', null, 'Never add to a loser'),
      kill('Position unchanged for 10–15 sessions (time stop)', 'rule', null, 'Exit and redeploy')
    ];
    const ms = F.master(T, 'daily'), msScore = ms.filter(x => x.ok === true).length;
    // handbook 100-point short-term scorecard
    const N = T.nifty;
    const bullRev = T.patD.some(p => p.ago <= 2 && p.bias === 'bull' && p.kind === 'reversal');
    const hb = [
      ['Market trend', 15, !N ? null : N.above40 && N.above10 && N.sma40Rising && N.sma10Rising ? 15 : N.above40 ? 8 : 0, 'Nifty above rising 50 and 200-day averages'],
      ['Sector strength', 10, isN(f.sectorVsNifty3m) ? (f.sectorVsNifty3m > 0 ? 10 : f.sectorVsNifty3m > -2 ? 5 : 0) : null, 'Sector outperforming over 3 months'],
      ['Stock trend', 20, [T.sma20, T.sma50, T.dma200].filter(x => T.price > x).length === 3 ? 20 : [T.sma20, T.sma50, T.dma200].filter(x => T.price > x).length === 2 ? 12 : [T.sma20, T.sma50, T.dma200].filter(x => T.price > x).length === 1 ? 5 : 0, 'Price above 20, 50, 200-day averages'],
      ['Setup', 20, (setup === 'breakout') || (pullback && bullRev) ? 20 : pullback || T.dc20Break === 'up' ? 10 : 0, 'Breakout from base, or pullback to support with reversal candle'],
      ['Volume', 10, T.volRatio >= 1.5 ? 10 : T.volRatio >= 1 ? 5 : 0, '1.5× average or more on the signal'],
      ['Momentum', 10, (T.rsi >= 50 && T.rsi <= 70) || (T.macdCross && T.macdCross.type === 'bull') ? 10 : T.rsi >= 40 && T.rsiUp ? 5 : 0, 'RSI 50 to 70, or a positive MACD cross'],
      ['Relative strength', 10, T.rsNearHigh ? 10 : isN(T.rs13) && T.rs13 > 0 ? 5 : isN(T.rs13) ? 0 : null, 'RS line at or near a 3-month high'],
      ['News and events', 5, Array.isArray(f.news) ? (f.news.some(x => x && x.tone === 'neg') ? 0 : 5) : null, 'No adverse item; possible positive catalyst']
    ].map(([k, max, v, rule]) => ({ k, max, v, rule }));
    const hbTotal = hb.reduce((a, b) => a + (isN(b.v) ? b.v : 0), 0);
    const hbBand = hbTotal >= 75 ? 'Consider a trade' : hbTotal >= 60 ? 'Watch list' : 'Pass';
    const kills = killers.filter(k => k.status === 'fail'), gFail = gates.filter(g => g.status === 'fail'), gNa = gates.filter(g => g.status === 'na');
    let label, tone, why = [];
    if (kills.length) { label = 'Reject'; tone = 'bad'; why.push(kills.map(k => k.label).slice(0, 2).join('; ') + (kills.length > 2 ? '…' : '')); }
    else if (gFail.length) { label = 'Skip'; tone = 'bad'; why.push(gFail.length + ' of ' + gates.length + ' gates fail — the stock must qualify before the setup is examined'); }
    else if (msScore >= 8) { label = 'Setup valid — full size'; tone = 'good'; why.push('Master scorecard ' + msScore + '/10 (8–10 = full planned size)'); }
    else if (msScore >= 5) { label = 'Setup valid — half size'; tone = 'mid'; why.push('Master scorecard ' + msScore + '/10 (5–7 = half size or wait for one more confirmation)'); }
    else { label = 'Skip'; tone = 'bad'; why.push('Master scorecard ' + msScore + '/10 — below 5, cash is a position'); }
    if (gNa.length && !kills.length) why.push(gNa.length + ' gate' + (gNa.length > 1 ? 's' : '') + ' unverified');
    why.push('Handbook scorecard ' + hbTotal + '/100 → ' + hbBand + (setup ? ' · setup: ' + setup : ' · no setup yet'));
    const ind = rows(T, ['ema', 'macd', 'dmi', 'st', 'rsi', 'bb', 'kc', 'atr', 'vol', 'mfi', 'vp', 'obv', 'srsi', 'chop']);
    const pats = { tf: 'daily', list: T.patD, primary: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 18, 19, 20, 21, 23, 24, 27, 28, 29, 31, 35, 36, 43, 48, 55, 56, 57, 59, 60, 62, 63] };
    return { goal: 'sw', gates, killers, ms, msScore, hb, hbTotal, hbBand, setup, verdict: { label, tone, why }, plan: { kind: 'swing', p: plan }, ind, pats, dNext };
  };

  // ============================================================ INTRADAY (Volume 4)
  F.intraday = (T, Fc, opt) => {
    const f = Fc || {};
    const inPlay = [
      ['|1-day return| > 4%', isN(T.ret.d1) && Math.abs(T.ret.d1) > 4, pp(T.ret.d1)],
      ['Volume > 1-week average', T.vol > T.vol1w, fmt(T.vol / T.vol1w, 2) + '× (BSE)'],
      ['RSI > 70 or < 30', T.rsi > 70 || T.rsi < 30, 'RSI ' + fmt(T.rsi, 0)],
      ['Within 3% of the 52-week high', T.offHigh <= 3, fmt(T.offHigh, 1) + '% below'],
      ['Result today / tomorrow', f.resultTodayTomorrow === true, f.resultTodayTomorrow ? 'yes' : 'no']
    ].map(([k, ok, v]) => ({ k, ok, v }));
    const playing = inPlay.some(x => x.ok);
    const trendDay = T.cprType === 'narrow' || (T.adx > 20 && T.chop < 61.8);
    const rangeDay = T.cprType === 'wide' || T.chop > 61.8;
    const dayType = trendDay && !rangeDay ? 'Trend day' : rangeDay && !trendDay ? 'Range day' : 'Mixed';
    const gates = [
      gate('Market capitalisation', '> ₹5,000 cr', cr(f.mcapCr), isN(f.mcapCr) ? f.mcapCr > 5000 : null, true),
      gate('Liquidity floor', '1-month average volume > 10 lakh shares', isN(f.avgVol1mNse) ? lakh(f.avgVol1mNse) + ' (NSE)' : 'NSE volume not found', isN(f.avgVol1mNse) ? f.avgVol1mNse > 1e6 : null, true),
      gate('Price band', '₹100 < price < ₹5,000', rs(T.price), T.price > 100 && T.price < 5000),
      gate('In-play test', 'passes at least one overlay', inPlay.filter(x => x.ok).map(x => x.k).join(' · ') || 'none', playing, true),
      gate('News known', 'you can name why it moved', f.inPlay || '—', f.inPlay ? true : playing ? false : null),
      Object.assign(gate('Direction permission', 'long only above VWAP and CPR with SuperTrend green; short only below', 'set at the open', null, true), { status: 'live' }),
      gate('Day classification', 'narrow CPR / ADX > 20 = trend tactics; wide CPR / high CHOP = range tactics', dayType + ' · CPR ' + T.cprType + ' · ADX ' + fmt(T.adx, 0) + ' · CHOP ' + fmt(T.chop, 0), true),
      Object.assign(gate('Stop defined in ticks', 'far side of VWAP or 1× ATR, known before entry', 'plan it pre-open', null, true), { status: 'live' }),
      gate('Size by risk', 'a stop-out costs ≤ 0.5–1% of capital', 'risk ' + fmt(opt.riskPct, 2, '%') + ' per trade', opt.riskPct <= 1, true),
      gate('Experience gate for event names', 'result-day names only for experienced traders', f.resultTodayTomorrow ? 'result day' : 'no result event', f.resultTodayTomorrow ? null : true)
    ];
    if (gates[9].status === 'na') gates[9].status = 'info';
    const killers = [
      kill('Illiquid candidate — fails the ₹5,000 cr / 10-lakh-share floor', cr(f.mcapCr) + ' · ' + lakh(f.avgVol1mNse), isN(f.mcapCr) && isN(f.avgVol1mNse) ? f.mcapCr < 5000 || f.avgVol1mNse < 1e6 : null),
      kill('Chasing an RSI-extreme number without a live price trigger', 'RSI ' + fmt(T.rsi, 0), null, T.rsi > 70 || T.rsi < 30 ? 'Stretched: reversal-WATCH only' : 'Not stretched'),
      kill('F&O ban period', f.fnoBan ? 'in ban' : 'not in ban', typeof f.fnoBan === 'boolean' ? f.fnoBan : null)
    ];
    const rules = ['No stop-loss order placed with the entry', 'Trading against the VWAP / CPR side', 'Blind entries in the first 5 minutes', 'Trading the 12–1 pm lunch lull', 'Fresh positions after ~3:00 pm', 'Daily max loss (1–2% of capital) hit and still at the terminal', 'Averaging a losing intraday position', 'Carrying an intraday loser overnight with leverage', 'Revenge sizing after two stop-outs', 'No journal after 6 months'];
    // pre-open scorecards (master scorecard with intraday substitutions)
    const up = [
      ['Last close above the next session\u2019s CPR (VWAP/CPR stand-in)', T.price > T.piv.tc],
      ['Short trend up (EMA9 > EMA21, SuperTrend 7/3 green)', T.ema9 > T.ema21 && T.st7Up],
      ['ADX above 20 and rising', T.adx > 20 && T.adxRising],
      ['MACD above its signal', T.macd > T.macdSig],
      ['RSI (9) between 40 and 70 and turning up', T.rsi9 >= 40 && T.rsi9 <= 70 && T.rsi9Up],
      ['Volume on up-days above the 20-day average', T.upVolAbove],
      ['OBV rising', T.obvUp],
      ['Price above the pivot point', T.price > T.piv.p],
      ['Stronger than the Nifty this week', isN(T.rs1w) ? T.rs1w > 0 : null],
      ['Support (S1) within 1× daily ATR', T.price - T.piv.s1 <= T.atr]
    ].map(([label, ok]) => ({ label, ok }));
    const dn = [
      ['Last close below the next session\u2019s CPR', T.price < T.piv.bc],
      ['Short trend down (EMA9 < EMA21, SuperTrend 7/3 red)', T.ema9 < T.ema21 && !T.st7Up],
      ['ADX above 20 and rising', T.adx > 20 && T.adxRising],
      ['MACD below its signal', T.macd < T.macdSig],
      ['RSI (9) between 30 and 60 and turning down', T.rsi9 >= 30 && T.rsi9 <= 60 && !T.rsi9Up],
      ['Volume on down-days above average', !T.upVolAbove],
      ['OBV falling', T.obvDown],
      ['Price below the pivot point', T.price < T.piv.p],
      ['Weaker than the Nifty this week', isN(T.rs1w) ? T.rs1w < 0 : null],
      ['Resistance (R1) within 1× daily ATR', T.piv.r1 - T.price <= T.atr]
    ].map(([label, ok]) => ({ label, ok }));
    const upS = up.filter(x => x.ok === true).length, dnS = dn.filter(x => x.ok === true).length;
    const bias = upS >= 6 && upS > dnS ? 'long' : dnS >= 6 && dnS > upS ? 'short' : 'none';
    // sizing table for stop distances (the live stop comes from VWAP / 15-min ATR)
    const riskRs = opt.capital * opt.riskPct / 100;
    const sizing = [0.5, 0.75, 1, 1.5].map(sp => { const dist = T.price * sp / 100; const qty = Math.floor(riskRs / dist); return { sp, dist, qty, value: qty * T.price }; });
    const gFail = gates.filter(g => g.status === 'fail'), kills = killers.filter(k => k.status === 'fail');
    let label, tone, why = [];
    const coreFails = gFail.filter(g => g.core && g.label !== 'In-play test');
    if (kills.length || coreFails.length) { label = 'Not on the watchlist'; tone = 'bad'; why.push([...kills.map(k => k.label), ...coreFails.map(g => g.label)].slice(0, 3).join(' · ')); }
    else if (!playing) { label = 'Not in play'; tone = 'mid'; why.push('No in-play overlay fired — sleepy stocks burn fees; a slot on tomorrow\u2019s list needs every gate'); }
    else { label = 'Watchlist — ' + dayType.toLowerCase(); tone = 'good'; why.push('Liquid and in play: ' + inPlay.filter(x => x.ok).map(x => x.k).join(', ')); }
    why.push('Pre-open bias: ' + (bias === 'none' ? 'none — let the open decide' : bias + ' (' + Math.max(upS, dnS) + '/10)') + ' · ' + dayType + ' expected');
    const ind = rows(T, ['cpr', 'piv', 'st', 'ema', 'rsi', 'srsi', 'imi', 'vol', 'atr', 'chop', 'hv', 'vp']);
    const pats = { tf: 'daily', list: T.patD, primary: [14, 15, 17, 25, 26, 76, 77, 78, 79, 82, 83, 84] };
    return { goal: 'id', gates, killers, rules, inPlay, dayType, up, dn, upS, dnS, bias, sizing, riskRs, verdict: { label, tone, why }, plan: { kind: 'intraday' }, ind, pats };
  };

  F.evaluate = (goal, T, Fc, opt) => ({ lt: F.longTerm, st: F.shortTerm, sw: F.swing, id: F.intraday }[goal])(T, Fc, opt);

  // ============================================================ one-page checklists (each volume's last page), Volume 1 screens and custom ratios, Volume 3 golden rules
  const ck = (label, ok, value) => ({ label, ok: ok === null || ok === undefined ? null : !!ok, value: value || '' });
  const all3 = arr => arr.some(x => x === false) ? false : arr.every(x => x === true) ? true : null;
  const num = (x, test) => isN(x) ? test(x) : null;
  const screen = (name, query, conds, manual) => {
    const v = conds.map(c => c[1]), miss = conds.filter(c => c[1] === false).map(c => c[0]), unk = conds.filter(c => c[1] === null).map(c => c[0]);
    return { name, query, manual, ok: all3(v), passed: v.filter(x => x === true).length + ' of ' + v.length + ' conditions met' + (miss.length ? ' · not met: ' + miss.join(', ') : '') + (unk.length ? ' · unknown: ' + unk.join(', ') : '') };
  };
  F.checklist = (goal, T, Fc, R, opt) => {
    const f = Fc || {}, isFin = fin(f), today = (opt && opt.today) || F.today();
    const B = (name, items) => ({ name, items });
    const kHit = R.killers.filter(k => k.status === 'fail').length;
    const killOk = kHit ? false : R.killers.every(k => k.status === 'pass') ? true : null;
    const dLast = f.lastResult && f.lastResult.date ? daysBetween(f.lastResult.date, today) : null;
    const dNext = f.nextResultDate ? daysBetween(today, f.nextResultDate) : null;
    if (goal === 'lt') {
      const ey = isN(f.pe) && f.pe > 0 ? 100 / f.pe : null;
      const opmOk = isN(f.opm) && isN(f.opmAvg) ? f.opm - f.opmAvg < 5 : null;
      const delev = isN(f.debtCr) && isN(f.debt5yAgoCr) && f.debt5yAgoCr > 0 ? f.debtCr / f.debt5yAgoCr : (isN(f.debtCr) && f.debtCr === 0 ? 0 : null);
      const blocks = [
        B('Universe', [ck('Market cap above ₹500 cr', num(f.mcapCr, x => x > 500), cr(f.mcapCr)), ck('Not an SME stock', typeof f.isSME === 'boolean' ? !f.isSME : null, f.isSME === true ? 'SME platform' : f.isSME === false ? 'main board' : ''), ck('Price above ₹20', T.price > 20, rs(T.price)), ck('Consolidated statements used', null, 'research reads consolidated figures')]),
        B('Quality', isFin ? [ck('ROA above 1% (lenders)', num(f.roa, x => x > 1), fmt(f.roa, 2, '%')), ck('ROE above 13–15%', num(f.roe, x => x > 13), fmt(f.roe, 1, '%')), ck('Price to book 1–2.5×', num(f.pb, x => x >= 1 && x <= 2.5), fmt(f.pb, 2, '×'))]
          : [ck('ROCE above 15%, latest and 5-yr average', isN(f.roce) && isN(f.roce5yAvg) ? f.roce > 15 && f.roce5yAvg > 15 : null, fmt(f.roce, 1, '%') + ' / ' + fmt(f.roce5yAvg, 1, '%')), ck('ROE above 15%', num(f.roe, x => x > 15), fmt(f.roe, 1, '%')), ck('ROA above 5–7%', num(f.roa, x => x > 5), fmt(f.roa, 1, '%'))]),
        B('Solvency', isFin ? [ck('Leverage tests skipped for lenders (use capital adequacy)', null, isN(f.car) ? 'CAR ' + fmt(f.car, 1, '%') : '')]
          : [ck('Debt to equity below 0.5', num(f.de, x => x < 0.5), fmt(f.de, 2)), ck('Interest cover above 4×', num(f.intCover, x => x > 4), fmt(f.intCover, 1, '×')), ck('Altman Z above 3', num(f.altmanZ, x => x > 3), fmt(f.altmanZ, 1)), ck('Contingent liabilities below 25% of net worth', num(f.contingentPctNW, x => x < 25), fmt(f.contingentPctNW, 1, '%'))]),
        B('Growth', [ck('Sales 5Y above 10% and 3Y above 8%', isN(f.salesCagr5y) && isN(f.salesCagr3y) ? f.salesCagr5y > 10 && f.salesCagr3y > 8 : null, fmt(f.salesCagr5y, 1, '%') + ' / ' + fmt(f.salesCagr3y, 1, '%')), ck('Profit 5Y above 12%', num(f.profitCagr5y, x => x > 12), fmt(f.profitCagr5y, 1, '%')), ck('EPS growth within 2–3 points of profit growth', isN(f.epsCagr5y) && isN(f.profitCagr5y) ? Math.abs(f.epsCagr5y - f.profitCagr5y) <= 3 : null, fmt(f.epsCagr5y, 1, '%') + ' vs ' + fmt(f.profitCagr5y, 1, '%'))]),
        B('Cash truth', [ck('5-yr CFO at least 80% of 5-yr PAT', num(f.cfoPat5y, x => x >= 0.8), isN(f.cfoPat5y) ? Math.round(f.cfoPat5y * 100) + '%' : ''), ck('Free cash flow positive over the cycle', num(f.fcf5yCr, x => x > 0), cr(f.fcf5yCr)), ck('Cash conversion cycle stable, under 60–90 days', isN(f.ccc) ? f.ccc < 90 && f.cccTrend !== 'worsening' : null, isN(f.ccc) ? fmt(f.ccc, 0) + ' days' + (f.cccTrend ? ', ' + f.cccTrend : '') : ''), ck('Debtor days not rising', isN(f.debtorDays) && isN(f.debtorDays3yAvg) ? f.debtorDays <= f.debtorDays3yAvg * 1.1 : null, fmt(f.debtorDays, 0) + ' vs ' + fmt(f.debtorDays3yAvg, 0) + ' (3-yr avg)')]),
        B('Ownership', [ck('Promoter holding above 40%', num(f.promoterPct, x => x > 40), fmt(f.promoterPct, 1, '%')), ck('Pledge below 5%', num(f.pledgePct, x => x < 5), fmt(f.pledgePct, 1, '%')), ck('Promoter holding change of zero or more', num(f.promoterChg1y, x => x >= 0), pp(f.promoterChg1y)), ck('No auditor red flags', typeof f.auditorFlag === 'boolean' ? !f.auditorFlag : null, f.auditorNote || '')]),
        B('Price', [ck('PE below 40 and below its own 5-yr median', isN(f.pe) ? f.pe < 40 && (!isN(f.pe5yMedian) || f.pe <= f.pe5yMedian) : null, fmt(f.pe, 1) + ' vs ' + fmt(f.pe5yMedian, 1)), ck('PEG below 1.5', num(f.peg, x => x < 1.5), fmt(f.peg, 2)), ck('Earnings yield above the 10-yr G-Sec (about 7%)', num(ey, x => x > 7), fmt(ey, 1, '%')), ck('Cyclicals priced on 5-yr average earnings', null, 'check by hand for cyclical businesses')]),
        B('Kill-list', [ck('No forensic killer hit — any one means reject', killOk, kHit + ' of ' + R.killers.length + ' hit')]),
        B('Entry and exit', [ck('Price above the 200-DMA, or buy in tranches', T.price > T.dma200, pp(T.ext200) + ' vs the 200-DMA'), ck('No thesis break: ROCE above 13–15%, no pledge, CFO in line, no promoter selling', all3([num(f.roce, x => x >= 13), num(f.pledgePct, x => x === 0), num(f.cfoPat5y, x => x >= 0.8), num(f.promoterChg1y, x => x >= 0)]), ''), ck('Trim past 5–8% of the portfolio; review every results season', null, 'portfolio rule')]),
        B('Golden numbers', [['ROCE', f.roce, x => x >= 15, '15'], ['ROE', f.roe, x => x >= 15, '15'], ['D/E', f.de, x => x <= 0.5, '0.5'], ['Interest cover', f.intCover, x => x >= 4, '4'], ['CFO / PAT', f.cfoPat5y, x => x >= 0.8, '0.8'], ['Pledge', f.pledgePct, x => x <= 5, '5'], ['Piotroski', f.piotroski, x => x >= 7, '7'], ['Altman Z', f.altmanZ, x => x >= 3, '3'], ['PEG', f.peg, x => x <= 1, '1']].map(([k, v, t, g]) => ck(k + ' (golden number ' + g + ')', isFin && ['D/E', 'Interest cover', 'Altman Z'].includes(k) ? null : num(v, t), fmt(v, 2))))
      ];
      const q81 = [num(f.mcapCr, x => x > 500), num(f.roce, x => x > 15), num(f.roce5yAvg, x => x > 15), num(f.roe, x => x > 15), num(f.de, x => x < 0.5), num(f.intCover, x => x > 4), num(f.salesCagr5y, x => x > 10), num(f.profitCagr5y, x => x > 12), num(f.salesCagr3y, x => x > 8), num(f.promoterPct, x => x > 40), num(f.pledgePct, x => x < 5), num(f.pe, x => x < 40)];
      const q82 = [num(f.pb, x => x < 1.5), num(f.piotroski, x => x >= 7), num(f.de, x => x < 1), num(f.mcapCr, x => x > 500)];
      const screens = [
        { name: 'Screen 8.1 — quality compounder', query: 'Market Capitalization > 500 AND Return on capital employed > 15 AND Average return on capital employed 5Years > 15 AND Return on equity > 15 AND Debt to equity < 0.5 AND Interest Coverage Ratio > 4 AND Sales growth 5Years > 10 AND Profit growth 5Years > 12 AND Sales growth 3Years > 8 AND Promoter holding > 40 AND Pledged percentage < 5 AND Price to Earning < 40',
          ok: all3(q81), passed: q81.filter(x => x === true).length + ' of 12 conditions met' + (q81.some(x => x === null) ? ', ' + q81.filter(x => x === null).length + ' unknown' : ''),
          manual: [ck('CFO vs PAT, 5-yr cumulative: at least 80%', num(f.cfoPat5y, x => x >= 0.8), isN(f.cfoPat5y) ? Math.round(f.cfoPat5y * 100) + '%' : ''), ck('OPM across 10 years stable or rising; latest not 5+ points above the 10-yr average', opmOk, fmt(f.opm, 1, '%') + ' vs ' + fmt(f.opmAvg, 1, '%')), ck('Debtor days and working-capital days flat or improving', f.wcTrend ? f.wcTrend !== 'worsening' : null, f.wcTrend || ''), ck('PE at or below own median, or justified by accelerating growth', isN(f.pe) && isN(f.pe5yMedian) ? f.pe <= f.pe5yMedian : null, fmt(f.pe, 1) + ' vs ' + fmt(f.pe5yMedian, 1) + (isN(f.industryPe) ? ' (industry ' + fmt(f.industryPe, 1) + ')' : '')), ck('Annual report and 2 concalls read: no related-party leaks, capex has a ROCE path, guidance credible', null, 'read the filings yourself')] },
        { name: 'Screen 8.2 — deep value at panic bottoms', query: 'Price to book value < 1.5 AND Piotroski score >= 7 AND Debt to equity < 1 AND Market Capitalization > 500', ok: all3(q82), passed: q82.filter(x => x === true).length + ' of 4 conditions met', note: 'Works only as an 8–10 name equal-weight basket at points of maximum fear; every name must still clear the kill-list.' },
        { name: 'Custom ratios 8.3', items: [ck('CFO / PAT (5-yr) at least 0.8 — profits are real', num(f.cfoPat5y, x => x >= 0.8), fmt(f.cfoPat5y, 2)), ck('Net debt / EBITDA below 2 (above 4 is fragile)', num(f.netDebtEbitda, x => x < 2), fmt(f.netDebtEbitda, 1)), ck('FCF yield above 4–5% — cash-cheap', num(f.fcfYield, x => x > 4), fmt(f.fcfYield, 1, '%')), ck('CWIP / gross block 10–30% (above 50% = stuck projects)', num(f.cwipPctGrossBlock, x => x <= 50), fmt(f.cwipPctGrossBlock, 0, '%')), ck('Deleveraging: debt ÷ debt 5 years back below 1', num(delev, x => x < 1), isN(delev) ? fmt(delev, 2) + (isN(f.debtCr) ? ' (' + cr(f.debtCr) + ' now)' : '') : '')] }
      ];
      return { title: 'Volume 1 one-page checklist', blocks, screens };
    }
    if (goal === 'st') {
      const q = f.q || {};
      const nearMA = [T.sma50, T.ema20, T.avwapLow].some(m => isN(m) && Math.abs(T.price / m - 1) <= 0.03);
      const blocks = [
        B('Universe', [ck('Market cap above ₹1,000 cr', num(f.mcapCr, x => x > 1000), cr(f.mcapCr)), ck('Not an SME stock', typeof f.isSME === 'boolean' ? !f.isSME : null, ''), ck('Price above ₹20', T.price > 20, rs(T.price)), ck('Result filed recently (last 90 days)', num(dLast, x => x <= 90), isN(dLast) ? Math.round(dLast) + ' days ago' : '')]),
        B('Results stack', [ck('Quarterly sales up more than 15% YoY', num(q.salesYoY, x => x > 15), pp(q.salesYoY)), ck('Quarterly profit up more than 20% YoY', num(q.patYoY, x => x > 20), pp(q.patYoY)), ck('OPM at least last quarter and the year-ago quarter', isN(q.opm) && isN(q.opmPrevQ) && isN(q.opmYearAgoQ) ? q.opm >= q.opmPrevQ && q.opm >= q.opmYearAgoQ : null, fmt(q.opm, 1, '%')), ck('2-year stack confirms', num(q.sales2yStack, x => x > 15), pp(q.sales2yStack)), ck('Growth is operating, not one-offs', typeof q.oneOffs === 'boolean' ? !q.oneOffs : null, q.oneOffNote || '')]),
        B('Tape stack', [ck('Price above the 200-DMA', T.price > T.dma200, pp(T.ext200)), ck('3-month return above zero', num(T.ret.m3, x => x > 0), pp(T.ret.m3)), ck('Within 20% of the 52-week high', T.offHigh < 20, fmt(T.offHigh, 1, '% below')), ck('Golden cross intact (for the 1-year plan)', T.golden, T.golden ? '50-DMA above 200-DMA' : '50-DMA below 200-DMA')]),
        B('Flows', [ck('FII change zero or more', num(f.fiiChgQ, x => x >= 0), pp(f.fiiChgQ)), ck('DII change zero or more', num(f.diiChgQ, x => x >= 0), pp(f.diiChgQ)), ck('Pledge below 10%', num(f.pledgePct, x => x < 10), fmt(f.pledgePct, 1, '%')), ck('No retail-froth shareholder spike', typeof f.shareholderSpike === 'boolean' ? !f.shareholderSpike : null, '')]),
        B('Entry', [ck('Near (just after) results', num(dLast, x => x <= 30), isN(dLast) ? Math.round(dLast) + ' days since the result' : ''), ck('Pullback to the 50-DMA, EMA20 or anchored VWAP (within 3%)', nearMA, ''), ck('RSI bouncing from 40–50', T.rsi >= 40 && T.rsi <= 55 && T.rsiUp, 'RSI ' + fmt(T.rsi, 0) + (T.rsiUp ? ' rising' : ' falling')), ck('Not 1–2 days before a result', isN(dNext) ? !(dNext >= 0 && dNext <= 2) : true, isN(dNext) ? 'next result in ' + Math.round(dNext) + ' days' : 'no date announced')]),
        B('Exit', [ck('No exit signal: close above the 50-DMA, or no heavy volume on a break', !(T.price < T.sma50 && T.volRatio >= 1.5), 'close ' + (T.price < T.sma50 ? 'below' : 'above') + ' the 50-DMA · volume ' + fmt(T.volRatio, 2) + '×'), ck('10–15% trailing stop, reviewed quarterly', null, 'set it with the order'), ck('Leave on the result that breaks the streak', typeof q.streakBroken === 'boolean' ? !q.streakBroken : null, q.streakBroken ? 'streak broken' : '')]),
        B('Kill-list', [ck('No result-season killer hit — any one means reject', killOk, kHit + ' of ' + R.killers.length + ' hit')]),
        B('Honesty', [ck('Trending market for this game (ADX above 20)', T.adx > 20, 'ADX ' + fmt(T.adx, 0)), ck('Size so one bad result stings, not kills (it can gap 10–15%)', null, 'position-size rule')])
      ];
      const screens = [screen('Earnings momentum screen (1–6 months)', 'Market Capitalization > 1000 AND YOY Quarterly sales growth > 15 AND YOY Quarterly profit growth > 20 AND OPM latest quarter > OPM preceding quarter AND OPM latest quarter > OPM preceding year quarter AND Current price > DMA 200 AND Return over 3months > 0 AND Pledged percentage < 10 AND Down from 52w high < 20', [
        ['market cap', num(f.mcapCr, x => x > 1000)], ['sales YoY', num(q.salesYoY, x => x > 15)], ['profit YoY', num(q.patYoY, x => x > 20)], ['OPM vs last quarter', isN(q.opm) && isN(q.opmPrevQ) ? q.opm > q.opmPrevQ : null], ['OPM vs year ago', isN(q.opm) && isN(q.opmYearAgoQ) ? q.opm > q.opmYearAgoQ : null], ['price above 200-DMA', T.price > T.dma200], ['3-month return', num(T.ret.m3, x => x > 0)], ['pledge', num(f.pledgePct, x => x < 10)], ['within 20% of high', T.offHigh < 20]],
        [ck('FII and DII holdings not falling', isN(f.fiiChgQ) && isN(f.diiChgQ) ? f.fiiChgQ >= 0 && f.diiChgQ >= 0 : null, pp(f.fiiChgQ) + ' / ' + pp(f.diiChgQ)), ck('Growth is operating, not other income or a tax write-back', typeof q.oneOffs === 'boolean' ? !q.oneOffs : null, q.oneOffNote || ''), ck('Not 1–2 days before the next result', isN(dNext) ? !(dNext >= 0 && dNext <= 2) : null, isN(dNext) ? Math.round(dNext) + ' days to the result' : ''), ck('Two-year sales stack is positive, not a weak base', num(q.sales2yStack, x => x > 0), pp(q.sales2yStack))])];
      return { title: 'Volume 2 one-page checklist', blocks, screens };
    }
    if (goal === 'sw') {
      const pb = T.rsi >= 40 && T.rsi <= 60 && (Math.abs(T.price - T.ema21) <= 1.5 * T.atr || Math.abs(T.price - T.bbMid) <= 1.5 * T.atr);
      const brk = T.offHigh < 5 && T.volRatio >= 1.5;
      const ign = (T.macdCross && T.macdCross.type === 'bull' && T.macdCross.ago <= 3) || (T.wkCross && T.wkCross.type === 'golden' && T.wkCross.weeksAgo <= 2);
      const trig = T.patD.some(p => p.ago <= 2 && p.bias === 'bull' && [1, 18, 19].includes(p.n));
      const p = R.plan && R.plan.p, stopPct = p ? (p.entry - p.stop) / p.entry * 100 : null;
      const lvl = [T.ema21, T.sma50, T.bbMid, T.supports[0] && T.supports[0].p].filter(isN).filter(m => Math.abs(T.price / m - 1) <= 0.03).length;
      const conf = T.patD.find(p => p.ago <= 3 && R.pats.primary.includes(p.n) && p.bias !== 'neutral');
      const dN = R.dNext;
      const blocks = [
        B('Universe', [ck('Market cap above ₹2,000 cr', num(f.mcapCr, x => x > 2000), cr(f.mcapCr)), ck('1-month average volume above 5 lakh shares', num(f.avgVol1mNse, x => x > 5e5), lakh(f.avgVol1mNse)), ck('Not an SME stock', typeof f.isSME === 'boolean' ? !f.isSME : null, ''), ck('Pledge below 10%', num(f.pledgePct, x => x < 10), fmt(f.pledgePct, 1, '%'))]),
        B('Trend gate', [ck('Price above the 50-DMA, 50-DMA above the 200-DMA', T.price > T.sma50 && T.sma50 > T.dma200, rs(T.price) + ' · ' + rs(T.sma50) + ' · ' + rs(T.dma200)), ck('6-month return above zero', num(T.ret.m6, x => x > 0), pp(T.ret.m6)), ck('Not 25% or more above the 200-DMA', T.ext200 < 25, pp(T.ext200)), ck('Nifty not in a downtrend', T.nifty ? !T.nifty.downtrend : null, T.nifty ? (T.nifty.above40 ? 'Nifty above its 40-week average' : 'Nifty below its 40-week average') : '')]),
        B('Entry frames — one is enough', [ck('Pullback: RSI 40–60 at EMA21 or the Bollinger mid-line', pb, 'RSI ' + fmt(T.rsi, 0)), ck('Breakout: under 5% from the 52-week high with volume 1.5–2× average', brk, fmt(T.offHigh, 1) + '% below the high · volume ' + fmt(T.volRatio, 2) + '×'), ck('Fresh ignition: golden cross or MACD cross', !!ign, T.macdCross ? T.macdCross.type + ' MACD cross ' + T.macdCross.ago + ' days ago' : 'no recent cross')]),
        B('Trigger — no trigger, no trade', [ck('Hammer, engulfing or piercing at the level', trig, ''), ck('RSI turning up', T.rsiUp, ''), ck('Volume up-tick', T.volRatio >= 1, fmt(T.volRatio, 2) + '× average')]),
        B('Risk', [ck('Stop 3–6% below the swing low, placed with the entry', isN(stopPct) ? stopPct >= 2.5 && stopPct <= 6.5 : null, isN(stopPct) ? fmt(stopPct, 1) + '% below entry' : ''), ck('Risk at most 1% of capital', opt && isN(opt.riskPct) ? opt.riskPct <= 1 : null, opt ? opt.riskPct + '%' : ''), ck('Reward to risk at least 2:1', p && p.best ? p.best.rr >= 2 : null, p && p.best ? fmt(p.best.rr, 1) + ':1' : ''), ck('At most 4–6 open positions; 10–15 session time stop', null, 'book rule')]),
        B('Manage', [ck('Hold: close above EMA21 and SuperTrend green', T.price > T.ema21 && T.stUp, 'EMA21 ' + rs(T.ema21) + ' · SuperTrend ' + (T.stUp ? 'green' : 'red'))]),
        B('Kill-list', [ck('No swing killer hit — any one means reject or exit', killOk, kHit + ' of ' + R.killers.length + ' hit')]),
        B('Scorecard', [ck('Master scorecard 8–10 for full size (5–7 half, below 5 skip)', R.msScore >= 8 ? true : R.msScore < 5 ? false : null, R.msScore + '/10')])
      ];
      const rules = [
        ck('1. Trend and location first — uptrend and price at a level', T.price > T.sma50 && lvl > 0, lvl ? lvl + ' level(s) within 3%' : 'no level within 3%'),
        ck('2. Wait for confirmation', conf ? conf.conf === 'confirmed' : null, conf ? conf.name + ' (' + (conf.conf || 'n/a') + ')' : 'no fresh pattern'),
        ck('3. Volume is the lie-detector — signal volume above average', T.volRatio >= 1.5 ? true : T.volRatio < 1 ? false : null, fmt(T.volRatio, 2) + '× average'),
        ck('4. The stop-loss is non-negotiable', p ? true : null, p ? 'stop ' + rs(p.stop) : 'no plan yet'),
        ck('5. Reward to risk at least 1:2', p && p.best ? p.best.rr >= 2 : null, p && p.best ? fmt(p.best.rr, 1) + ':1' : ''),
        ck('6. Size by risk, not by tip — 1–2% of capital', opt && isN(opt.riskPct) ? opt.riskPct <= 2 : null, opt ? opt.riskPct + '% per trade' : ''),
        ck('7. Higher timeframe wins — weekly trend agrees', T.wmacd > T.wmacdSig && T.price > T.dma200, 'weekly MACD ' + (T.wmacd > T.wmacdSig ? 'above' : 'below') + ' signal · ' + pp(T.ext200) + ' vs 200-DMA'),
        ck('8. Confluence multiplies edge — two or more things at the level', lvl + (trig ? 1 : 0) >= 2, (lvl + (trig ? 1 : 0)) + ' found'),
        ck('9. Avoid the news-grenade — no event in the window', isN(dN) ? !(dN >= 0 && dN <= 21) && !f.eventInWindow : (f.eventInWindow ? false : null), f.eventInWindow || (isN(dN) ? 'next result in ' + Math.round(dN) + ' days' : '')),
        ck('10. Probabilities, not prophecies — lose small when wrong', null, 'mindset')
      ];
      const mistakes = ['Indicator overload and clones — use 3–4 tools from different families', 'Fading strong trends — RSI can stay above 70 for weeks', 'No higher-timeframe context — always go top-down', 'Trading the chop — filter with ADX above 20, or CHOP / VHF', 'Using repainting tools live — ZigZag and the latest fractal change after the fact', 'Acting on divergence alone — wait for price confirmation', 'Curve-fitting settings — standard settings plus discipline', 'Same settings for every stock — let ATR adapt stops and size', 'Fighting the index — no longs while the Nifty is in a clear downtrend', 'Confusing look-alikes — the two MFIs and the two RVIs are different tools', 'No journal, no review'];
      const liquid = [['market cap', num(f.mcapCr, x => x > 2000)], ['1-month average volume', num(f.avgVol1mNse, x => x > 5e5)]];
      const mc = liquid[0], volUp = T.volRatio > 1;
      const yoy = f.q && isN(f.q.patYoY) ? f.q.patYoY : f.profitYoYQ;
      const screens = [
        screen('Screen A — pullback in an uptrend', 'Market Capitalization > 2000 AND Volume 1month average > 500000 AND Current price > DMA 50 AND DMA 50 > DMA 200 AND RSI > 40 AND RSI < 60 AND Return over 6months > 0 AND Pledged percentage < 10', [...liquid, ['price above 50-DMA', T.price > T.sma50], ['50 above 200-DMA', T.sma50 > T.dma200], ['RSI 40–60', T.rsi > 40 && T.rsi < 60], ['6-month return', num(T.ret.m6, x => x > 0)], ['pledge', num(f.pledgePct, x => x < 10)]]),
        screen('Screen B1 — golden cross today', 'Market Capitalization > 2000 AND Volume 1month average > 500000 AND DMA 50 > DMA 200 AND DMA 50 previous day < DMA 200 previous day', [...liquid, ['50 above 200-DMA today', T.sma50 > T.dma200], ['50 below 200-DMA yesterday', isN(T.sma50Prev) && isN(T.dma200Prev) ? T.sma50Prev < T.dma200Prev : null]]),
        screen('Screen B2 — MACD bull cross today', 'Market Capitalization > 2000 AND Volume > Volume 1month average AND MACD > MACD Signal AND MACD Previous Day < MACD Signal Previous Day AND Current price > DMA 200', [mc, ['volume above its average', volUp], ['MACD crossed up today', !!(T.macdCross && T.macdCross.type === 'bull' && T.macdCross.ago === 0)], ['price above 200-DMA', T.price > T.dma200]]),
        screen('Screen C — 52-week-high breakout', 'Market Capitalization > 2000 AND Down from 52w high < 5 AND Volume > Volume 1month average AND YOY Quarterly profit growth > 15', [mc, ['under 5% from the high', T.offHigh < 5], ['volume above its average', volUp], ['profit YoY above 15%', num(yoy, x => x > 15)]])
      ];
      return { title: 'Volume 3 one-page checklist', blocks, rules, mistakes, screens };
    }
    if (goal === 'id') {
      const blocks = [
        B('Universe (evening)', [ck('Market cap above ₹5,000 cr', num(f.mcapCr, x => x > 5000), cr(f.mcapCr)), ck('1-month average volume above 10 lakh shares', num(f.avgVol1mNse, x => x > 1e6), lakh(f.avgVol1mNse)), ck('Price between ₹100 and ₹5,000', T.price > 100 && T.price < 5000, rs(T.price)), ck('At least one in-play overlay', R.inPlay.some(x => x.ok), R.inPlay.filter(x => x.ok).length + ' of 5')]),
        B('Pre-market', [ck('CPR width read (narrow = trend day)', null, T.cprType + ' · ' + fmt(T.piv.width, 2) + '%'), ck('Pivots and previous-day high / low noted', null, 'P ' + rs(T.piv.p) + ' · PDH ' + rs(T.pdh) + ' · PDL ' + rs(T.pdl)), ck('Global cues and India VIX checked', f.globalCues || isN(f.indiaVix) ? true : null, (isN(f.indiaVix) ? 'VIX ' + fmt(f.indiaVix, 1) : '') + (f.globalCues ? ' · ' + f.globalCues : '')), ck('Plan written: entry, stop, target, size', null, 'before the open')]),
        B('Direction', [ck('Long only above VWAP and CPR with SuperTrend green; short only below', null, 'decided at the open · pre-open bias ' + R.bias), ck('Opening range first; no blind first-5-minute trades', null, 'clock rule')]),
        B('Risk', [ck('Stop with every order (far side of VWAP or 1× ATR)', null, 'daily ATR ' + rs(T.atr)), ck('A stop-out costs at most 0.5–1% of capital', opt && isN(opt.riskPct) ? opt.riskPct <= 1 : null, opt ? opt.riskPct + '%' : ''), ck('Max daily loss 1–2%, then close the terminal', null, opt ? rs(opt.capital * 0.01) + '–' + rs(opt.capital * 0.02) : '')]),
        B('Clock', [ck('No fresh trades after about 3:00 pm; square off 3:15–3:20 pm; skip the 12–1 pm lull', null, 'clock rule')]),
        B('F&O', [ck('Price up with OI up = strong', f.oi && f.oi.read ? f.oi.read === 'long buildup' : null, f.oi && f.oi.read ? f.oi.read : 'needs F&O data'), ck('Resistance at the max call-OI strike, support at the max put-OI strike', null, f.oi && isN(f.oi.maxCallOiStrike) ? rs(f.oi.maxPutOiStrike) + ' – ' + rs(f.oi.maxCallOiStrike) : ''), ck('HV checked against IV before buying premium', isN(f.iv) && isN(T.hv) ? f.iv <= T.hv * 1.2 : null, 'HV ' + fmt(T.hv, 1, '%') + (isN(f.iv) ? ' · IV ' + fmt(f.iv, 1, '%') : ''))]),
        B('Kill-list', [ck('No candidate killer hit; behaviour rules kept', killOk, kHit + ' of ' + R.killers.length + ' hit')]),
        B('Reality', [ck('SEBI: 71% of intraday traders lose; six months of journal with no edge = move up a timeframe', null, 'read it daily')])
      ];
      return { title: 'Volume 4 one-page checklist', blocks };
    }
    return null;
  };

  // ============================================================ what each report checks (shown before a run)
  F.GOALS = root.FRAME_GOALS || {};

  if (typeof module !== 'undefined') module.exports = F;
  else root.FRAME = F;
})(typeof window !== 'undefined' ? window : globalThis);
