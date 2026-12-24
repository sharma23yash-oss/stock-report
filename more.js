/* The rest of the guides: chart patterns, Fibonacci, risk measures, valuation models, peers, macro,
   sector measures, forensics, the 100-question checklist and the discipline rules.
   Every section is plain data ({title, note, parts}) so the page and the text export share it. */
(function (root) {
  const isN = x => typeof x === 'number' && isFinite(x);
  const last = a => a[a.length - 1];
  const mean = a => a.reduce((p, x) => p + x, 0) / a.length;
  const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((p, x) => p + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const med = a => { const s = a.filter(isN).slice().sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const RF = 7.4, ERP = 7; // handbook: 10-year G-Sec about 7.4% (Dec 2026), equity risk premium 6–8%

  const num = (x, d = 1, suf = '') => isN(x) ? (Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x).toLocaleString('en-IN', { maximumFractionDigits: d }).replace(/^-/, '\u2212') + suf : '\u2014';
  const rs = x => isN(x) ? (x < 0 ? '\u2212' : '') + '\u20b9' + Math.abs(x).toLocaleString('en-IN', { maximumFractionDigits: Math.abs(x) >= 1000 ? 0 : 2 }) : '\u2014';
  const cr = x => isN(x) ? (x < 0 ? '\u2212' : '') + '\u20b9' + Math.round(Math.abs(x)).toLocaleString('en-IN') + ' cr' : '\u2014';
  const pc = x => isN(x) ? (x > 0.05 ? '+' : x < -0.05 ? '\u2212' : '') + Math.abs(x).toFixed(1) + '%' : '\u2014';
  const text = x => typeof x === 'string' && x.trim() ? x.trim() : null;

  // ============================================================ chart patterns (handbook ch.34)
  const lineFit = pts => {
    const n = pts.length, mx = mean(pts.map(p => p.i)), my = mean(pts.map(p => p.p));
    let a = 0, b = 0; pts.forEach(p => { a += (p.i - mx) * (p.p - my); b += (p.i - mx) ** 2; });
    const m = b ? a / b : 0, c = my - m * mx;
    return { at: i => m * i + c, m, err: Math.max(...pts.map(p => Math.abs(p.p - (m * p.i + c)) / p.p)), n };
  };

  function chartPatterns(bars, tf, IND) {
    const out = [];
    const all = bars.slice(tf === 'weekly' ? -156 : -100);
    const n = all.length; if (n < 30) return out;
    const L = n - 1, C = all.map(b => b.c), price = C[L];
    const weekly = tf === 'weekly';
    const sw = IND.swings(all, weekly ? 2 : 3), H = sw.hi, Lo = sw.lo;
    const tol = weekly ? 0.045 : 0.03, minSep = weekly ? 6 : 10, recent = weekly ? 30 : 40;
    const vAvg = i => { const s = all.slice(Math.max(0, i - 20), i); return s.length ? mean(s.map(b => b.v)) : 0; };
    const firstBreak = (from, level, up) => { for (let i = Math.max(1, from); i < n; i++) { const lv = typeof level === 'function' ? level(i) : level; if (up ? C[i] > lv : C[i] < lv) return i; } return -1; };
    const minLow = (a, b) => { let k = a; for (let i = a; i <= b; i++) if (all[i].l < all[k].l) k = i; return { i: k, p: all[k].l }; };
    const maxHigh = (a, b) => { let k = a; for (let i = a; i <= b; i++) if (all[i].h > all[k].h) k = i; return { i: k, p: all[k].h }; };
    const push = (name, bias, from, level, height, invalid, note, brkIdx) => {
      const up = bias === 'bull';
      const lv = typeof level === 'function' ? level(brkIdx >= 0 ? brkIdx : L) : level;
      const target = up ? lv + height : lv - height;
      if (!(lv > 0) || !(target > 0)) return;
      if (brkIdx >= 0 && L - brkIdx > (weekly ? 6 : 12)) return;            // old news
      if (up ? price < invalid : price > invalid) return;                      // pattern failed
      if (brkIdx >= 0 && (up ? price >= target : price <= target)) return;     // target already met
      if (brkIdx >= 0 && (up ? price < lv * 0.98 : price > lv * 1.02)) return; // fell back through
      if (brkIdx < 0 && Math.abs(price / lv - 1) > (weekly ? 0.15 : 0.1)) return; // too far from the trigger to matter
      const vol = brkIdx > 5 ? all[brkIdx].v >= 1.3 * vAvg(brkIdx) : null;
      out.push({ name, bias, tf, status: brkIdx >= 0 ? 'confirmed' : 'forming', level: lv, target, invalid, from: all[from].t, to: all[brkIdx >= 0 ? brkIdx : L].t, vol, note });
    };
    const priorMove = (i, up) => { const k = Math.max(0, i - (weekly ? 26 : 30)); if (i - k < 8) return false; return up ? all[i].h / minLow(k, i).p - 1 >= 0.08 : 1 - all[i].l / maxHigh(k, i).p >= 0.08; };

    // double top / double bottom
    for (const isTop of [true, false]) {
      const P = isTop ? H : Lo;
      for (let b = P.length - 1; b >= 1 && b >= P.length - 2; b--) {
        const p2 = P[b]; if (L - p2.i > recent) continue;
        const p1 = P.slice(0, b).reverse().find(q => p2.i - q.i >= minSep && Math.abs(q.p / p2.p - 1) <= tol);
        if (!p1) continue;
        const mid = isTop ? minLow(p1.i, p2.i) : maxHigh(p1.i, p2.i), top = isTop ? Math.max(p1.p, p2.p) : Math.min(p1.p, p2.p);
        const between = all.slice(p1.i + 1, p2.i);
        if (between.some(x => isTop ? x.h > top * 1.01 : x.l < top * 0.99)) continue;
        const height = Math.abs(top - mid.p); if (height / top < 0.05 || !priorMove(p1.i, isTop)) continue;
        push(isTop ? 'Double top' : 'Double bottom', isTop ? 'bear' : 'bull', p1.i, mid.p, height, isTop ? top * 1.01 : top * 0.99,
          (isTop ? 'Two peaks near ' : 'Two troughs near ') + rs(top) + '; only the break of the middle ' + (isTop ? 'trough' : 'peak') + ' confirms.', firstBreak(p2.i + 1, mid.p, !isTop));
        break;
      }
    }
    // head and shoulders, and the inverse
    for (const inv of [false, true]) {
      const P = inv ? Lo : H;
      for (let k = P.length - 1; k >= 2 && k >= P.length - 2; k--) {
        const l = P[k - 2], h = P[k - 1], r = P[k]; if (L - r.i > recent) continue;
        const beyond = inv ? h.p < l.p * 0.97 && h.p < r.p * 0.97 : h.p > l.p * 1.03 && h.p > r.p * 1.03;
        if (!beyond || Math.abs(l.p / r.p - 1) > 0.06 || !priorMove(l.i, !inv)) continue;
        const t1 = inv ? maxHigh(l.i, h.i) : minLow(l.i, h.i), t2 = inv ? maxHigh(h.i, r.i) : minLow(h.i, r.i);
        const neck = lineFit([t1, t2]);
        if (Math.abs(t2.p / t1.p - 1) > 0.08) continue;
        push(inv ? 'Inverse head and shoulders' : 'Head and shoulders', inv ? 'bull' : 'bear', l.i, i => neck.at(i), Math.abs(h.p - neck.at(h.i)), inv ? r.p * 0.99 : r.p * 1.01,
          'Three ' + (inv ? 'troughs' : 'peaks') + ', the middle one ' + (inv ? 'lowest' : 'highest') + '; a close beyond the neckline confirms' + (inv ? ' (volume matters here).' : '.'), firstBreak(r.i + 1, i => neck.at(i), inv));
        break;
      }
    }
    // triangles, wedges and rectangle from the last swing points
    const window_ = weekly ? 52 : 60;
    const hs = H.filter(x => x.i >= n - window_).slice(-3), ls = Lo.filter(x => x.i >= n - window_).slice(-3);
    if (hs.length >= 2 && ls.length >= 2) {
      const fh = lineFit(hs), fl = lineFit(ls), a = Math.min(hs[0].i, ls[0].i), lastPivot = Math.max(last(hs).i, last(ls).i);
      const span = L - a;
      if (span >= (weekly ? 10 : 20) && fh.err <= 0.025 && fl.err <= 0.025 && L - lastPivot <= recent) {
        const mh = fh.m * span / price, ml = fl.m * span / price, flat = 0.03;
        const g0 = fh.at(a) - fl.at(a), g1 = fh.at(lastPivot) - fl.at(lastPivot), narrowing = g1 > 0 && g1 < g0 * 0.75;
        let name = null, bias = null, note = '';
        if (Math.abs(mh) <= flat && ml > flat) { name = 'Ascending triangle'; bias = 'bull'; note = 'Flat resistance with rising lows; usually resolves upward.'; }
        else if (Math.abs(ml) <= flat && mh < -flat) { name = 'Descending triangle'; bias = 'bear'; note = 'Flat support with falling highs; usually resolves downward.'; }
        else if (mh < -flat && ml > flat && narrowing) { name = 'Symmetrical triangle'; bias = 'either'; note = 'Highs and lows converging; follow the direction of the break.'; }
        else if (mh > flat && ml > flat && narrowing) { name = 'Rising wedge'; bias = 'bear'; note = 'Both lines rise but converge; momentum is shrinking.'; }
        else if (mh < -flat && ml < -flat && narrowing) { name = 'Falling wedge'; bias = 'bull'; note = 'Both lines fall but converge; selling pressure is shrinking.'; }
        else if (Math.abs(mh) <= flat && Math.abs(ml) <= flat && g1 / price >= 0.05) { name = 'Rectangle (range)'; bias = 'either'; note = 'Price is swinging between support and resistance until one gives way.'; }
        if (name && g0 > 0) {
          const up = firstBreak(lastPivot + 1, i => fh.at(i), true), dn = firstBreak(lastPivot + 1, i => fl.at(i), false);
          const height = Math.max(g0, g1);
          const dir = up >= 0 && (dn < 0 || up < dn) ? 'bull' : dn >= 0 ? 'bear' : null;
          if (dir) push(name, dir, a, dir === 'bull' ? i => fh.at(i) : i => fl.at(i), height, dir === 'bull' ? fl.at(L) : fh.at(L), note, dir === 'bull' ? up : dn);
          else {
            const side = bias === 'either' ? (fh.at(L) - price < price - fl.at(L) ? 'bull' : 'bear') : bias;
            push(name, side, a, side === 'bull' ? i => fh.at(i) : i => fl.at(i), height, side === 'bull' ? fl.at(L) * 0.99 : fh.at(L) * 1.01, note, -1);
          }
        }
      }
    }
    // flags: a sharp pole then a shallow drift against it
    const poleBars = weekly ? 8 : 12, poleMin = weekly ? 0.18 : 0.1;
    for (const up of [true, false]) {
      let best = null;
      for (let p = L - 4; p >= Math.max(poleBars, L - 24); p--) {
        const start = up ? minLow(p - poleBars, p) : maxHigh(p - poleBars, p);
        const tip = up ? all[p].h : all[p].l, size = up ? tip / start.p - 1 : 1 - tip / start.p;
        if (size < poleMin || (best && size <= best.size)) continue;
        const rest = all.slice(p + 1);
        if (up ? rest.slice(0, -1).some(x => x.c > tip) : rest.slice(0, -1).some(x => x.c < tip)) continue;
        const pull = up ? tip - Math.min(...rest.map(x => x.l)) : Math.max(...rest.map(x => x.h)) - tip;
        const height = Math.abs(tip - start.p);
        if (pull / height > 0.5 || rest.length > 20) continue;
        best = { p, start, tip, size, height, rest };
      }
      if (best) {
        const far = up ? Math.min(...best.rest.map(x => x.l)) : Math.max(...best.rest.map(x => x.h));
        push(up ? 'Bull flag' : 'Bear flag', up ? 'bull' : 'bear', best.start.i, best.tip, best.height, up ? far * 0.995 : far * 1.005,
          'A sharp ' + (up ? 'rise' : 'fall') + ' (the pole, ' + num(best.size * 100, 0, '%') + ') then a shallow drift; the move resumes on a close beyond the pole tip.', firstBreak(best.p + 1, best.tip, up));
      }
    }
    // cup and handle
    if (n >= 50) {
      for (let c = L - 4; c >= Math.max(35, L - 30); c--) {
        if (!(all[c].h >= all[c - 1].h && all[c].h >= all[c + 1].h)) continue;
        const a = maxHigh(0, c - 30 > 0 ? c - 30 : 0);
        if (c - a.i < 30 || Math.abs(all[c].h / a.p - 1) > 0.05) continue;
        const b = minLow(a.i, c), depth = 1 - b.p / a.p, mid = (b.i - a.i) / (c - a.i);
        if (depth < 0.12 || depth > 0.45 || mid < 0.25 || mid > 0.75) continue;
        const rim = Math.max(a.p, all[c].h), after = all.slice(c + 1), handle = (all[c].h - Math.min(...after.map(x => x.l))) / (all[c].h - b.p);
        if (handle > 0.5 || after.length < 4) continue;
        push('Cup and handle', 'bull', a.i, rim, rim - b.p, Math.min(...after.map(x => x.l)) * 0.99,
          'A rounded base ' + num(depth * 100, 0, '%') + ' deep, then a small handle' + (handle > 0.34 ? ' (deeper than a third of the cup, so weaker).' : '.'), firstBreak(c + 1, rim, true));
        break;
      }
    }
    return out;
  }

  // ============================================================ Fibonacci (handbook ch.37)
  function fib(bars, tf) {
    const b = bars.slice(tf === 'weekly' ? -52 : -90); if (b.length < 20) return null;
    let hi = 0, lo = 0; b.forEach((x, i) => { if (x.h > b[hi].h) hi = i; if (x.l < b[lo].l) lo = i; });
    const H = b[hi].h, L = b[lo].l, up = lo < hi, price = last(b).c;
    return { tf, up, hi: H, lo: L, hiT: b[hi].t, loT: b[lo].t, done: (up ? (H - price) / (H - L) : (price - L) / (H - L)) * 100, levels: [0.236, 0.382, 0.5, 0.618, 0.786].map(r => ({ r, p: up ? H - r * (H - L) : L + r * (H - L) })) };
  }

  // ============================================================ risk and return (handbook ch.27)
  function risk(daily, weekly, nifty) {
    const c = weekly.map(x => x.c), n = c.length, o = {};
    const at = k => n > k ? c[n - 1 - k] : null;
    const ret = k => isN(at(k)) ? (last(c) / at(k) - 1) * 100 : null;
    const nm = new Map((nifty || []).map(x => [x.t, x.c]));
    const al = weekly.filter(x => nm.has(x.t)).map(x => ({ s: x.c, n: nm.get(x.t) }));
    const nret = k => al.length > k ? (al[al.length - 1].n / al[al.length - 1 - k].n - 1) * 100 : null;
    const dc = daily.map(x => x.c), dr = dc.slice(-63).map((x, i, a) => i ? Math.log(x / a[i - 1]) : null).slice(1);
    const periods = [['1 month', 4, 1], ['3 months', 13, 1], ['6 months', 26, 1], ['1 year', 52, 1], ['3 years a year', 156, 3], ['5 years a year', 260, 5]];
    const ann = (r, y) => !isN(r) ? null : y === 1 ? r : (Math.pow(1 + r / 100, 1 / y) - 1) * 100;
    o.returns = periods.map(([k, w, y]) => { const s = ann(ret(w), y), m = ann(nret(w), y); return { k, s, m, x: isN(s) && isN(m) ? s - m : null }; });
    const rets = a => a.slice(1).map((x, i) => x / a[i] - 1);
    const w1 = rets(c.slice(-53));
    o.vol60 = dr.length > 30 ? sd(dr) * Math.sqrt(252) * 100 : null;
    o.vol1y = w1.length > 30 ? sd(w1) * Math.sqrt(52) * 100 : null;
    const r1y = ret(52);
    o.sharpe = isN(o.vol1y) && o.vol1y && isN(r1y) ? (r1y - RF) / o.vol1y : null;
    if (w1.length > 30 && isN(r1y)) {
      const t = RF / 100 / 52, down = Math.sqrt(mean(w1.map(x => Math.min(0, x - t) ** 2))) * Math.sqrt(52) * 100;
      o.sortino = down ? (r1y - RF) / down : null;
    }
    const win = al.slice(-105);
    if (win.length > 40) {
      const a = rets(win.map(x => x.s)), b = rets(win.map(x => x.n)), ma = mean(a), mb = mean(b);
      let cov = 0, vb = 0; for (let i = 0; i < a.length; i++) { cov += (a[i] - ma) * (b[i] - mb); vb += (b[i] - mb) ** 2; }
      o.beta = vb ? cov / vb : null;
      o.corr = vb ? cov / (a.length - 1) / (sd(a) * sd(b)) : null;
      o.betaAdj = isN(o.beta) ? 0.67 * o.beta + 0.33 : null;
      const m1 = nret(52);
      o.alpha = isN(o.beta) && isN(r1y) && isN(m1) ? r1y - (RF + o.beta * (m1 - RF)) : null;
    }
    const mdd = k => { if (n < Math.min(k, 30)) return null; let peak = 0, worst = 0; c.slice(-k).forEach(x => { peak = Math.max(peak, x); worst = Math.max(worst, 1 - x / peak); }); return worst * 100; };
    o.mdd1 = mdd(52); o.mdd3 = n > 104 ? mdd(156) : null; o.mdd5 = n > 208 ? mdd(260) : null;
    return o;
  }

  // ============================================================ long-term chart frame (handbook ch.40)
  function longFrame(weekly, IND, F) {
    const c = weekly.map(x => x.c), n = c.length; if (n < 40) return null;
    const ma = IND.sma(c, 30), m = last(ma), m8 = ma[ma.length - 9], price = last(c);
    const slope = isN(m8) ? (m / m8 - 1) * 100 : 0;
    const before = c[n - 40] || c[0];
    let stage;
    if (price > m && slope > 1) stage = [2, 'advancing', 'the stage to buy or hold'];
    else if (price < m && slope < -1) stage = [4, 'declining', 'avoid; recheck the thesis if you hold it'];
    else if (before > price * 1.08) stage = [1, 'basing', 'buy only in parts, or wait for stage 2'];
    else stage = [3, 'topping or going sideways', 'no fresh full-size buying'];
    const mo = F.monthly(weekly);
    const w200 = n >= 200 ? mean(c.slice(-200)) : null;
    const lows = k => mo.length > 1 ? Math.min(...mo.slice(-k - 1, -1).map(x => isN(x.l) ? x.l : x.c)) : null;
    return { stage: stage[0], stageName: stage[1], stageNote: stage[2], ma30: m, slope, w200, low6m: lows(6), low12m: lows(12), price };
  }

  // ============================================================ valuation (handbook ch.17–18)
  function valuation(T, f, rk) {
    if (!f) return null;
    const price = T.price, fin = ['bank', 'nbfc', 'insurer'].includes(f.type);
    const beta = clamp(rk && isN(rk.betaAdj) ? rk.betaAdj : 1, 0.7, 1.8), ke = RF + beta * ERP;
    const o = { beta, ke, fin, price, methods: [] };
    const roe = isN(f.roe5yAvg) ? f.roe5yAvg : f.roe;
    if (isN(f.eps) && isN(f.bvps) && f.eps > 0 && f.bvps > 0) { o.graham = Math.sqrt(22.5 * f.eps * f.bvps); o.methods.push('Graham number'); }
    if (isN(roe) && roe > 0) {
      const g = Math.min(8, ke - 3, roe * 0.7);
      o.g = g; o.pbJ = (roe - g) / (ke - g); o.peJ = (1 - g / roe) / (ke - g) * 100; o.methods.push('Justified multiples');
    }
    // discounted cash flow, ten years with growth fading to the terminal rate
    const sh = f.sharesCr, base = f.fcfBaseCr, nd = isN(f.netDebtCr) ? f.netDebtCr : 0;
    if (!fin && isN(base) && base > 0 && isN(sh) && sh > 0) {
      const de = isN(f.de) && f.de >= 0 ? f.de : 0, e = 1 / (1 + de), wacc = e * ke + (1 - e) * 9.5 * 0.75;
      const dg = f.dcfGrowth || {}, gb = clamp(isN(dg.base) ? dg.base : isN(f.salesCagr5y) ? f.salesCagr5y : 10, -5, 25);
      const gs = { bear: clamp(isN(dg.bear) ? dg.bear : gb - 4, -10, 25), base: gb, bull: clamp(isN(dg.bull) ? dg.bull : gb + 4, -5, 30) };
      const value = (g1, w, tg) => {
        let cf = base, pv = 0;
        for (let t = 1; t <= 10; t++) { const g = t <= 5 ? g1 : g1 + (tg - g1) * (t - 5) / 5; cf *= 1 + g / 100; pv += cf / Math.pow(1 + w / 100, t); }
        const tv = w > tg + 0.5 ? cf * (1 + tg / 100) / ((w - tg) / 100) : NaN, ptv = tv / Math.pow(1 + w / 100, 10);
        return { v: (pv + ptv - nd) / sh, share: ptv / (pv + ptv) * 100 };
      };
      const cases = {}; for (const k of ['bear', 'base', 'bull']) cases[k] = { g: gs[k], ...value(gs[k], wacc, 5) };
      const ev = 0.25 * cases.bear.v + 0.5 * cases.base.v + 0.25 * cases.bull.v;
      const sens = [-1, 0, 1].map(dw => ({ w: wacc + dw, v: [4, 5, 6].map(tg => value(gs.base, wacc + dw, tg).v) }));
      let lo = -30, hi = 70; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (value(mid, wacc, 5).v > price) hi = mid; else lo = mid; }
      o.dcf = { wacc, base, gs, cases, ev, sens, reverse: lo <= -29.9 || lo >= 69.9 ? null : lo };
      o.methods.push('Discounted cash flow', 'Reverse DCF');
    }
    if (isN(f.dps) && f.dps > 0 && isN(f.payoutPct) && f.payoutPct >= 40 && isN(o.g)) { o.ddm = f.dps * (1 + o.g / 100) / ((ke - o.g) / 100); o.methods.push('Dividend discount'); }
    if (isN(f.bvps) && f.bvps > 0 && isN(roe) && roe > 0) {
      const keep = 1 - clamp(isN(f.payoutPct) ? f.payoutPct : 30, 0, 95) / 100;
      let bv = f.bvps, v = f.bvps;
      for (let t = 1; t <= 10; t++) { const r = roe + (ke - roe) * (t - 1) / 10; v += (r - ke) / 100 * bv / Math.pow(1 + ke / 100, t); bv *= 1 + r / 100 * keep; }
      o.ri = v; o.methods.push('Residual income');
    }
    if (fin && isN(f.bvps) && isN(f.nnpaCr) && isN(f.sharesCr) && f.sharesCr > 0) { const abv = f.bvps - f.nnpaCr / f.sharesCr; if (abv > 0) o.abv = { v: abv, p: price / abv }; }
    if (Array.isArray(f.sotp) && f.sotp.length > 1 && isN(f.sharesCr) && f.sharesCr > 0) {
      const parts = f.sotp.filter(x => x && isN(x.valueCr));
      if (parts.length > 1) { o.sotp = { parts, v: (parts.reduce((a, x) => a + x.valueCr, 0) - nd) / f.sharesCr }; o.methods.push('Sum of the parts'); }
    }
    o.intrinsic = o.dcf ? o.dcf.ev : fin && isN(o.ri) ? o.ri : null;
    o.mos = isN(o.intrinsic) && o.intrinsic > 0 ? (o.intrinsic - price) / o.intrinsic * 100 : null;
    o.need = isN(f.mcapCr) && f.mcapCr >= 50000 ? [15, 20] : [30, 40];
    const growth = isN(f.dcfGrowth && f.dcfGrowth.base) ? f.dcfGrowth.base : isN(f.epsCagr5y) ? clamp(f.epsCagr5y, -5, 20) : null;
    const rerate = isN(f.pe) && f.pe > 0 && isN(f.pe5yMedian) && f.pe5yMedian > 0 ? (Math.pow(f.pe5yMedian / f.pe, 1 / 5) - 1) * 100 : null;
    if (isN(growth)) o.total = { growth, rerate: isN(rerate) ? rerate : 0, div: isN(f.divYield) ? f.divYield : 0 };
    if (isN(f.avgEps5y) && f.avgEps5y > 0) o.peNorm = price / f.avgEps5y;
    return o;
  }

  function valSection(v, f) {
    if (!v) return null;
    const P = v.price, gap = x => pc((x / P - 1) * 100);
    const parts = [];
    const rows = [];
    if (v.dcf) rows.push(['Discounted cash flow (25/50/25 expected value)', rs(v.dcf.ev), gap(v.dcf.ev)]);
    if (isN(v.ri)) rows.push(['Residual income (book value + returns above cost of equity)', rs(v.ri), gap(v.ri)]);
    if (isN(v.ddm)) rows.push(['Dividend discount model', rs(v.ddm), gap(v.ddm)]);
    if (v.sotp) rows.push(['Sum of the parts', rs(v.sotp.v), gap(v.sotp.v)]);
    if (isN(v.graham)) rows.push(['Graham number \u221a(22.5 \u00d7 EPS \u00d7 book value)', rs(v.graham), gap(v.graham)]);
    if (rows.length) parts.push({ table: { head: ['Method', 'Value a share', 'vs price'], rows } });
    else parts.push({ p: 'The research did not return the inputs (cash flow, shares, EPS, book value) for an intrinsic value.' });
    if (v.dcf) {
      parts.push({ h: 'DCF scenarios' }, { table: { head: ['Case', 'Cash-flow growth, years 1\u20135', 'Value a share', 'Terminal value share'], rows: ['bear', 'base', 'bull'].map(k => [k[0].toUpperCase() + k.slice(1), pc(v.dcf.cases[k].g), rs(v.dcf.cases[k].v), num(v.dcf.cases[k].share, 0, '%')]) } });
      parts.push({ h: 'Sensitivity: discount rate against terminal growth' }, { table: { head: ['Discount rate', 'Terminal 4%', 'Terminal 5%', 'Terminal 6%'], rows: v.dcf.sens.map(s => [num(s.w, 1, '%'), ...s.v.map(rs)]) } });
      parts.push({ p: 'Reverse DCF: today\u2019s price needs free cash flow to grow ' + (isN(v.dcf.reverse) ? num(v.dcf.reverse, 1, '%') + ' a year for five years before fading to 5%' : 'at a rate outside \u221230% to 70%') + '. Ask whether that is believable.' });
      if (v.dcf.cases.base.share > 75) parts.push({ p: 'More than 75% of the value sits in the terminal year, so treat the DCF with caution.' });
      parts.push({ muted: 'Base free cash flow ' + cr(v.dcf.base) + ' \u00b7 discount rate ' + num(v.dcf.wacc, 1, '%') + ' \u00b7 cost of equity ' + num(v.ke, 1, '%') + ' = 7.4% + ' + num(v.beta, 2) + ' beta \u00d7 7% premium.' });
    }
    if (isN(v.mos)) parts.push({ checks: [{ label: 'Margin of safety of at least ' + v.need[0] + '\u2013' + v.need[1] + '% for a company this size', ok: v.mos >= v.need[0], value: v.mos >= 0 ? pc(v.mos) : 'none: the price is ' + num((P / v.intrinsic - 1) * 100, 0, '%') + ' above the estimated value' }] });
    const m = [];
    if (isN(v.peJ)) m.push(['Forward PE that returns justify', num(v.peJ, 1), num(f.pe, 1) + ' (trailing)'], ['Price to book that returns justify', num(v.pbJ, 2), num(f.pb, 2)]);
    if (isN(f.pe) && f.pe > 0) m.push(['Earnings yield against the 10-year bond (7.4%)', 'above 7.4%', num(100 / f.pe, 1, '%')]);
    if (isN(v.peNorm)) m.push(['PE on 5-year average earnings (cyclicals)', 'below the peak-year PE', num(v.peNorm, 1)]);
    if (v.abv) m.push(['Price to adjusted book (net worth less net NPA)', 'lenders', num(v.abv.p, 2) + ' on ' + rs(v.abv.v)]);
    if (m.length) parts.push({ h: 'Multiples' }, { table: { head: ['Test', 'Reference', 'This stock'], rows: m } });
    const rr = isN(f.roe5yAvg) ? f.roe5yAvg : f.roe;
    if (isN(v.peJ) && rr < v.ke) parts.push({ muted: 'Return on equity (' + num(rr, 1, '%') + ') is below the cost of equity (' + num(v.ke, 1, '%') + '), so the justified multiples come out very low: at these returns, growth does not add value.' });
    if (v.total) {
      const t = v.total.growth + v.total.rerate + v.total.div;
      parts.push({ h: 'Where a five-year return could come from' }, { table: { head: ['Source', 'A year'], rows: [['Earnings growth (assumed)', pc(v.total.growth)], ['Multiple moving back to its 5-year median', pc(v.total.rerate)], ['Dividend yield', pc(v.total.div)], ['Total, against a cost of equity of ' + num(v.ke, 1, '%'), pc(t)]] } });
    }
    if (v.sotp) parts.push({ h: 'Sum of the parts' }, { table: { head: ['Segment', 'Method', 'Value'], rows: v.sotp.parts.map(x => [x.segment || '', x.method || '', cr(x.valueCr)]) } });
    if (text(f.dcfNote)) parts.push({ muted: f.dcfNote });
    return { id: 'r-val', nav: 'Valuation', title: 'Intrinsic value', note: 'Handbook chapters 17\u201318: ' + v.methods.length + ' methods. A model is an estimate, not a price promise.', parts };
  }

  // ============================================================ peers (handbook ch.26)
  const PEER_COLS = [['mcapCr', 'M-cap \u20b9 cr', 0], ['pe', 'PE', 1], ['pb', 'PB', 1], ['evEbitda', 'EV/EBITDA', 1], ['roce', 'ROCE %', 1], ['roe', 'ROE %', 1], ['salesCagr3y', 'Sales 3Y %', 1], ['opm', 'OPM %', 1], ['de', 'D/E', 2]];
  function peerData(f) {
    const peers = ((f && Array.isArray(f.peers) && f.peers) || []).filter(p => p && p.name).slice(0, 6);
    if (!peers.length) return null;
    const median = {}; PEER_COLS.forEach(([k]) => median[k] = med(peers.map(p => p[k])));
    return { peers, median };
  }
  function peerSection(f) {
    const d = peerData(f); if (!d) return null;
    const cols = PEER_COLS.filter(([k]) => isN(f[k]) || d.peers.some(p => isN(p[k])));
    const row = (p, name) => [name || p.name, ...cols.map(([k, , dp]) => num(p[k], dp))];
    const prem = cols.map(([k]) => isN(f[k]) && isN(d.median[k]) && d.median[k] > 0 && !['mcapCr', 'de'].includes(k) ? pc((f[k] / d.median[k] - 1) * 100) : '\u2014');
    return { id: 'r-peer', nav: 'Peers', title: 'Peer comparison', note: d.peers.length + ' peers. Compare businesses of similar model and size; a premium needs a reason.', parts: [{ table: { head: ['Company', ...cols.map(c => c[1])], rows: [row(f, (f.company || 'This stock') + ' (this stock)'), ...d.peers.map(p => row(p)), row(d.median, 'Peer median'), ['Premium (+) or discount', ...prem]] } }] };
  }

  // ============================================================ macro (handbook ch.6)
  function macroSection(f) {
    const m = (f && f.macro) || {};
    const have = isN(m.repo) || isN(m.gsec10y) || isN(m.niftyPe);
    const repo = isN(m.repo) ? m.repo : 6, g = isN(m.gsec10y) ? m.gsec10y : RF, npe = isN(m.niftyPe) ? m.niftyPe : 20.7;
    const parts = [{ table: { head: ['Variable', 'Reading'], rows: [
      ['RBI repo rate', num(repo, 2, '%') + (text(m.stance) ? ' \u00b7 ' + m.stance : '')],
      ['CPI inflation', isN(m.cpi) ? num(m.cpi, 1, '%') : '\u2014'],
      ['10-year government bond yield', num(g, 2, '%')],
      ['Nifty 50 PE (five-year average about 21.7)', num(npe, 1)],
      ['Nifty earnings yield against the bond yield', num(100 / npe, 1, '%') + ' vs ' + num(g, 1, '%') + ' \u2014 the gap is the growth the market is relying on'],
      ['Economic-cycle phase', text(m.phase) || '\u2014'],
      ['Sectors that usually lead this phase', text(m.leadingSectors) || '\u2014']] } }];
    if (Array.isArray(m.keyVariables) && m.keyVariables.length) parts.push({ h: 'The variables that matter to this company' }, { list: m.keyVariables });
    if ((Array.isArray(m.helps) && m.helps.length) || (Array.isArray(m.hurts) && m.hurts.length)) parts.push({ h: 'Working for it now' }, { list: m.helps && m.helps.length ? m.helps : ['None identified'] }, { h: 'Working against it now' }, { list: m.hurts && m.hurts.length ? m.hurts : ['None identified'] });
    if (!have) parts.push({ muted: 'Research returned no macro figures; these are the handbook\u2019s snapshot of December 2026. Refresh them before use.' });
    return { id: 'r-mac', nav: 'Macro', title: 'Macro setting', note: 'Handbook chapter 6', parts };
  }

  // ============================================================ sector measures (handbook ch.19)
  function sectorSection(f) {
    const k = ((f && Array.isArray(f.sectorKpis) && f.sectorKpis) || []).filter(x => x && x.kpi);
    if (!k.length) return null;
    const ok = v => v === 'good' ? true : v === 'weak' ? false : null;
    return { id: 'r-kpi', nav: 'Sector measures', title: 'Sector-specific measures', note: 'General ratios mislead in several sectors; these are the handbook\u2019s measures for ' + (f.sector || 'this sector') + '.', parts: [{ table: { head: ['Measure', 'This company', 'Healthy zone', 'View'], rows: k.map(x => [x.kpi, x.value === null || x.value === undefined || x.value === '' ? '\u2014' : String(x.value), x.healthy || '', ok(x.verdict) === true ? 'Good' : ok(x.verdict) === false ? 'Weak' : x.verdict === 'ok' ? 'Acceptable' : '\u2014']) } }] };
  }

  // ============================================================ forensics (handbook ch.20)
  const FLAGS = ['Profit grows but operating cash flow does not', 'Receivable days rising for two or more years', 'Inventory growing much faster than sales', 'Auditor resigns mid-term or is replaced often', 'Audit qualification or going-concern emphasis', 'Small, unknown auditor for a large company', 'Large related-party sales, loans or guarantees', 'Many loss-making subsidiaries with little disclosure', 'Cash on the books yet low interest income', 'Cash on the books yet rising debt', 'Frequent capitalisation of expenses or interest', 'Depreciation rate far below peers', 'Very low tax paid against reported profit', 'Repeated \u201cexceptional\u201d losses', 'CFO or company secretary leaves suddenly', 'Promoter pledge rising, holding falling', 'Name change or shift into a fashionable sector', 'Repeated equity or warrant issues to insiders', 'Margins far above all peers with no clear reason', 'Results delayed or restated'];
  function redFlags(f) {
    if (!f) return null;
    const res = {}; const src = f.redFlags || {};
    (Array.isArray(src) ? src : Object.entries(src).map(([n, v]) => Array.isArray(v) ? { n: +n, status: v[0], note: v[1] } : { n: +n, ...(typeof v === 'string' ? { status: v } : v) })).forEach(x => { if (x && x.n >= 1 && x.n <= 20) res[x.n] = { s: String(x.status || '').toLowerCase(), note: x.note || '' }; });
    const calc = {};
    if (isN(f.debtorDays) && isN(f.debtorDays3yAvg) && f.debtorDays > f.debtorDays3yAvg * 1.25) calc[2] = 'debtor days ' + num(f.debtorDays, 0) + ' against a 3-year average of ' + num(f.debtorDays3yAvg, 0);
    if (isN(f.cfoPat5y) && f.cfoPat5y < 0.6) calc[1] = '5-year cash from operations is only ' + num(f.cfoPat5y * 100, 0, '%') + ' of profit';
    if (f.auditorFlag === true) calc[5] = f.auditorNote || 'auditor issue reported';
    if (f.pledgeRising === true && isN(f.promoterChg1y) && f.promoterChg1y < 0) calc[16] = 'pledge rising while promoter holding fell';
    if (isN(f.taxRate) && f.taxRate < 15 && !text(f.taxExemption)) calc[13] = 'tax rate ' + num(f.taxRate, 0, '%') + ' with no stated exemption';
    const list = FLAGS.map((label, i) => { const n = i + 1, r = res[n]; const yes = calc[n] || (r && r.s === 'yes'); const no = !yes && r && r.s === 'no'; return { n, label, state: yes ? 'raised' : no ? 'clear' : 'check', note: calc[n] || (r && r.note) || '' }; });
    return { list, raised: list.filter(x => x.state === 'raised').length, clear: list.filter(x => x.state === 'clear').length };
  }
  function beneish(f) {
    const b = f && f.beneish; if (!b || !b.cur || !b.prev) return null;
    const c = b.cur, p = b.prev;
    const keys = ['receivables', 'sales', 'cogs', 'currentAssets', 'ppe', 'totalAssets', 'depreciation', 'sga', 'longTermDebt', 'currentLiabilities', 'netIncome', 'cfo'];
    if (!keys.every(k => isN(c[k]) && isN(p[k]))) return null;
    const gm = x => (x.sales - x.cogs) / x.sales, aq = x => 1 - (x.currentAssets + x.ppe) / x.totalAssets, dep = x => x.depreciation / (x.depreciation + x.ppe), lev = x => (x.longTermDebt + x.currentLiabilities) / x.totalAssets;
    const r = { DSRI: (c.receivables / c.sales) / (p.receivables / p.sales), GMI: gm(p) / gm(c), AQI: aq(c) / aq(p), SGI: c.sales / p.sales, DEPI: dep(p) / dep(c), SGAI: (c.sga / c.sales) / (p.sga / p.sales), LVGI: lev(c) / lev(p), TATA: (c.netIncome - c.cfo) / c.totalAssets };
    if (!Object.values(r).every(isN)) return null;
    const m = -4.84 + 0.92 * r.DSRI + 0.528 * r.GMI + 0.404 * r.AQI + 0.892 * r.SGI + 0.115 * r.DEPI - 0.172 * r.SGAI + 4.679 * r.TATA - 0.327 * r.LVGI;
    return { m, r };
  }
  function forensicSection(f, fin) {
    const rf = redFlags(f); if (!rf) return null;
    const parts = [{ p: rf.raised ? rf.raised + ' raised. One flag is a question; several together are usually an answer.' : rf.clear ? 'No flag raised among the ' + rf.clear + ' that could be checked.' : 'None of the twenty could be checked from this research. Check each one in the filings.' }];
    const word = { raised: 'RAISED', clear: 'Clear', check: 'Check in filings' };
    const tbl = a => ({ table: { head: ['#', 'Red flag', 'State', 'Evidence'], rows: a.map(x => [String(x.n), x.label, word[x.state], x.note]) } });
    const up = rf.list.filter(x => x.state === 'raised');
    if (up.length) parts.push(tbl(up));
    parts.push({ fold: { summary: 'All twenty red flags (' + rf.clear + ' clear, ' + (20 - rf.clear - rf.raised) + ' to check)', parts: [tbl(rf.list)] } });
    const bm = fin ? null : beneish(f);
    const chk = [];
    if (!fin) chk.push({ label: 'Beneish M-score below \u22121.78 (above it suggests a higher chance of earnings manipulation)', ok: bm ? bm.m < -1.78 : null, value: bm ? num(bm.m, 2) : 'needs two years of statement lines' });
    chk.push({ label: 'No cash-and-debt paradox (large cash and large debt together)', ok: isN(f.cashCr) && isN(f.debtCr) && isN(f.mcapCr) ? !(f.cashCr > 0.1 * f.mcapCr && f.debtCr > 0.1 * f.mcapCr) || fin : null, value: isN(f.cashCr) ? 'cash ' + cr(f.cashCr) + ' \u00b7 debt ' + cr(f.debtCr) : '' });
    parts.push({ checks: chk });
    if (bm) parts.push({ muted: Object.entries(bm.r).map(([k, v]) => k + ' ' + num(v, 2)).join(' \u00b7 ') + '. The score produces false alarms in fast-growing firms.' });
    parts.push({ fold: { summary: 'The 30-minute forensic routine', parts: [{ list: ['Auditor\u2019s report: opinion, key audit matters, emphasis paragraphs', 'CARO annexure: defaults, unpaid statutory dues, loans to related parties, fraud reporting', 'Five-year cash from operations against five-year profit', 'Related-party and contingent-liability notes', 'Interest income against average cash', 'Auditor, CFO and director changes', 'Regulatory orders against the company and promoters'] }] } });
    return { id: 'r-for', nav: 'Forensics', title: 'Forensic review', note: 'Handbook chapter 20: twenty red flags, Beneish M-score', parts };
  }

  // ============================================================ extra ratios from the volumes
  function ratioSection(goal, f) {
    if (!f) return null;
    const fin = ['bank', 'nbfc', 'insurer'].includes(f.type);
    const rows = [];
    const add = (k, v, ideal) => rows.push([k, v, ideal]);
    if (goal === 'lt') {
      add('ROIC (after tax)', num(f.roic, 1, '%'), 'above the cost of capital');
      add('Incremental ROCE (on capital added over 5 years)', num(f.incrementalRoce, 1, '%'), 'at or above the current ROCE');
      if (isN(f.npm) && isN(f.assetTurnover) && isN(f.roe) && isN(f.de)) add('DuPont: margin \u00d7 asset turnover \u00d7 leverage', num(f.npm, 1, '%') + ' \u00d7 ' + num(f.assetTurnover, 2) + ' \u00d7 ' + num(f.roe / (f.npm * f.assetTurnover), 2), 'ROE from margin and turnover, not leverage');
      add('Gross margin / net margin', num(f.gpm, 1, '%') + ' / ' + num(f.npm, 1, '%'), 'stable or rising');
      if (!fin) add('Inventory days (3-year average)', num(f.inventoryDays, 0) + ' (' + num(f.inventoryDays3yAvg, 0) + ')', 'steady or falling');
      add('Dividend payout', num(f.payoutPct, 0, '%'), 'paid out of real cash flow');
      add('Mohanram G-score', isN(f.gScore) ? num(f.gScore, 0) + '/8' : '\u2014', '6 or more for richly valued growth names');
      add('Export share of revenue', num(f.exportsPct, 0, '%'), 'adds rupee and destination-economy exposure');
    }
    if (goal === 'st') {
      const q = f.q || {};
      add('Gross margin / net margin', num(q.gpm, 1, '%') + ' / ' + num(q.npm, 1, '%'), 'rising with operating margin');
      add('Quarterly EPS (year ago)', (isN(q.eps) ? rs(q.eps) : '\u2014') + ' (' + (isN(q.epsYearAgo) ? rs(q.epsYearAgo) : '\u2014') + ')', 'rising year on year');
      add('Interest cost, quarter on quarter', isN(q.interestQoQ) ? pc(q.interestQoQ) : '\u2014', 'a jump is a warning');
      add('Tax rate this quarter', num(q.taxRate, 0, '%'), 'near 25%; an unusually low rate flatters profit');
      add('Export share of revenue', num(f.exportsPct, 0, '%'), 'adds rupee and destination-economy exposure');
      add('FII holding', num(f.fiiPct, 1, '%'), 'very high FII ownership is sold hard in global risk-off');
    }
    if (!rows.length || !rows.some(r => !/^[\u2014 /()%]*(\/8)?$/.test(r[1]))) return null;
    return { id: 'r-rat', nav: 'More ratios', title: goal === 'lt' ? 'Deeper ratios' : 'Quarter detail', note: goal === 'lt' ? 'Volume 1 and the handbook' : 'Volume 2, section 2', parts: [{ table: { head: ['Measure', 'This stock', 'What to look for'], rows } }] };
  }

  // ============================================================ chart, Fibonacci, risk, long-term frame
  function chartSection(px, T) {
    if (!px) return null;
    const parts = [];
    const P = px.patterns || [];
    if (P.length) parts.push({ table: { head: ['Pattern', 'State', 'Trigger level', 'First target', 'Fails at', 'What it is'], rows: P.map(p => [p.name + ' (' + p.tf + ', ' + (p.bias === 'bull' ? 'bullish' : 'bearish') + ')', p.status === 'confirmed' ? 'Confirmed ' + p.to + (p.vol === true ? ' on volume' : p.vol === false ? ', weak volume' : '') : 'Forming \u2014 wait for a close ' + (p.bias === 'bull' ? 'above' : 'below') + ' the trigger', rs(p.level), rs(p.target), rs(p.invalid), p.note]) } });
    else parts.push({ p: 'No head-and-shoulders, double top or bottom, triangle, wedge, rectangle, flag or cup-and-handle is complete or close to its trigger.' });
    parts.push({ muted: 'Target = breakout level \u00b1 pattern height. Detected by rule from swing points; check the chart before acting.' });
    if (px.fib) {
      const x = px.fib;
      parts.push({ h: 'Fibonacci retracements' }, { p: 'Last ' + (x.tf === 'weekly' ? 'year' : '90 sessions') + ': ' + (x.up ? 'up-swing ' + rs(x.lo) + ' to ' + rs(x.hi) : 'down-swing ' + rs(x.hi) + ' to ' + rs(x.lo)) + '. Price has retraced ' + num(x.done, 0, '%') + ' of it.' },
        { table: { head: ['Level', 'Price', 'From here'], rows: x.levels.map(l => [num(l.r * 100, 1, '%'), rs(l.p), pc((l.p / T.price - 1) * 100)]) } }, { muted: 'Use a level only where other evidence sits at the same place.' });
    }
    return { id: 'r-chart', nav: 'Chart patterns', title: 'Chart patterns and Fibonacci', note: 'Handbook chapters 34 and 37', parts };
  }
  function riskSection(px) {
    const r = px && px.risk; if (!r) return null;
    const dd = x => isN(x) ? '\u2212' + num(x, 1, '%') : '\u2014';
    return { id: 'r-rm', nav: 'Risk measures', title: 'Return and risk measures', note: 'Handbook chapter 27, from adjusted weekly prices against the Nifty BeES ETF (price only, no dividends)', parts: [
      { table: { head: ['Period', 'Stock', 'Nifty', 'Excess'], rows: r.returns.map(x => [x.k, pc(x.s), pc(x.m), pc(x.x)]) } },
      { table: { head: ['Measure', 'Value', 'How to read it'], rows: [
        ['Volatility, last 60 sessions (annualised)', num(r.vol60, 0, '%'), 'daily standard deviation \u00d7 \u221a252'],
        ['Volatility, last year', num(r.vol1y, 0, '%'), 'higher means a smaller position'],
        ['Beta, two years weekly (adjusted)', num(r.beta, 2) + ' (' + num(r.betaAdj, 2) + ')', 'above 1 amplifies the market'],
        ['Correlation with the Nifty', num(r.corr, 2), 'low correlation diversifies'],
        ['Alpha, last year', pc(r.alpha), 'return not explained by market risk'],
        ['Sharpe ratio, last year', num(r.sharpe, 2), 'return above 7.4% per unit of total risk'],
        ['Sortino ratio, last year', num(r.sortino, 2), 'penalises only falls'],
        ['Maximum drawdown: 1 / 3 / 5 years', dd(r.mdd1) + ' / ' + dd(r.mdd3) + ' / ' + dd(r.mdd5), 'the fall you must be able to sit through']] } }] };
  }
  function longSection(px, T) {
    const l = px && px.long; if (!l) return null;
    const lag = T.nifty && isN(T.ret.m6) && T.ret.m6 < 0 && T.nifty.r26 > 5;
    return { id: 'r-lf', nav: 'Long-term chart', title: 'The long-term chart frame', note: 'Handbook chapter 40: stage analysis, monthly support and the 200-week average', parts: [
      { table: { head: ['Test', 'Reading'], rows: [
        ['Stage', 'Stage ' + l.stage + ', ' + l.stageName + ' \u2014 ' + l.stageNote],
        ['30-week average', rs(l.ma30) + ', ' + pc(l.slope) + ' over 8 weeks'],
        ['200-week average', isN(l.w200) ? rs(l.w200) + ' (' + pc((l.price / l.w200 - 1) * 100) + ' from here)' : 'less than 200 weeks of history'],
        ['Monthly support: lowest low of 6 and 12 months', rs(l.low6m) + ' \u00b7 ' + rs(l.low12m)]] } },
      { checks: [{ label: 'Not in a long downtrend while the market rises', ok: T.nifty ? !lag : null, value: lag ? 'recheck the thesis: someone may know something' : '' }, { label: 'Buy in stage 2, or in parts during a stage 1 base', ok: l.stage === 2 ? true : l.stage === 4 ? false : null, value: 'stage ' + l.stage }] },
      { h: 'Staged buying' }, { table: { head: ['Tranche', 'Share of planned position', 'Trigger'], rows: [['1', '40%', 'Thesis complete and price inside your buy zone'], ['2', '30%', 'The next results confirm the thesis'], ['3', '30%', 'A dip with the thesis intact, or a fresh breakout']] } },
      { h: 'When to sell' }, { list: ['The thesis is broken: moat erodes, governance problem, debt spirals', 'Price goes far above even your bull-case value', 'A clearly better opportunity exists after costs and tax', 'The position has grown past your risk limit'] },
      { muted: 'A fall in price alone is not a reason to sell, or to buy. Recheck the facts.' }] };
  }

  // ============================================================ the 100-question checklist (handbook appendix C)
  const DD = { 2: 'revenue split by segment is known', 3: 'profit split by segment is known', 4: 'who the customers are is known', 5: 'no single customer dominates sales', 6: 'no single supplier is critical', 7: 'what drives volume is clear', 8: 'price rises can be passed on', 9: 'there is an identifiable moat', 11: 'the business has survived a bad year', 12: 'growth does not need heavy new capital', 13: 'industry growth rate is known', 14: 'low penetration leaves room to grow', 15: 'competition is not destroying prices', 16: 'entry barriers are meaningful', 17: 'substitution risk is limited', 18: 'regulatory risk is limited', 21: 'currency exposure is known', 22: 'commodity exposure is known', 25: 'past management guidance was mostly met', 27: 'related-party dealings are small', 28: 'management pay is reasonable', 29: 'independent directors are credible', 30: 'no sudden CFO or auditor exits', 31: 'no serious regulatory orders', 32: 'minority shareholders have been treated fairly', 33: 'audit opinion is clean', 34: 'key audit matters are identified', 35: 'CARO annexure shows no defaults', 36: 'accounting policy changes are explained', 39: 'no repeated exceptional items', 45: 'goodwill on the balance sheet is supported', 47: 'interest income is consistent with the cash held', 57: 'debt maturities are covered', 59: 'the latest credit-rating rationale raises no concern', 76: 'insider trades show no worrying selling', 79: 'no material litigation against company or promoters' };
  function checklist100(goal, T, f0, R, px, v) {
    const f = f0 || {}, dd = f.dd || {};
    const fin = ['bank', 'nbfc', 'insurer'].includes(f.type);
    const peers = peerData(f), pm = (peers && peers.median) || {};
    const q = f.q || {};
    const plan = R.plan ? R.plan.p || R.plan.c || null : null;
    const a = (ok, value) => ({ ok: ok === undefined ? null : ok, value: value || '' });
    const t = (x, fn, s) => isN(x) ? a(!!fn(x), s === undefined ? num(x, 1) : s) : a(null);
    const res = n => { const r = dd[n] || dd[String(n)]; if (!r) return a(null); const s = String(Array.isArray(r) ? r[0] : r.a || '').toLowerCase(); return a(s === 'yes' ? true : s === 'no' ? false : null, (Array.isArray(r) ? r[1] : r.e) || ''); };
    const done = (cond, value) => a(cond ? true : null, value);
    const you = value => a(null, value || 'do this yourself');
    const oi = isN(f.otherIncomePctPbt) ? f.otherIncomePctPbt : q.otherIncomePctPbt;
    const trend = up => up === true ? 'up' : up === false ? 'down' : '\u2014';
    const l = px && px.long, rk = px && px.risk;
    const valTop = v && isN(v.pbJ) ? v.pbJ : null;
    const sizeValue = plan ? plan.value : R.plan && R.plan.amount;
    const traded = isN(f.avgVol1mNse) ? f.avgVol1mNse * T.price : null;
    const bear = f.valuation && f.valuation.bear && f.valuation.bear.value;
    const stop = plan ? plan.stop : R.plan && R.plan.review;
    const G = [];
    const g = (name, items) => G.push({ name, items: items.map(([n, label, r]) => ({ n, label, ok: r.ok, value: r.value })) });
    g('Business', [
      [1, 'I can explain what it sells in two sentences', you(f.business ? 'read \u201cBusiness\u201d above, then say it in your own words' : '')],
      [2, 'I know the revenue split by segment', res(2)], [3, 'I know the profit split by segment', res(3)], [4, 'I know who the customers are', res(4)], [5, 'No single customer dominates sales', res(5)], [6, 'No single supplier is critical', res(6)], [7, 'I know what drives volume', res(7)], [8, 'Price rises can be passed on', res(8)], [9, 'There is an identifiable moat', res(9)],
      [10, 'The moat shows in returns (ROCE above 15% over five years)', fin ? t(f.roe, x => x > 14, 'ROE ' + num(f.roe, 1, '%')) : t(f.roce5yAvg, x => x > 15, num(f.roce5yAvg, 1, '%'))],
      [11, 'The business has survived a bad year', res(11)], [12, 'Growth does not need heavy new capital', res(12)]]);
    g('Industry and macro', [
      [13, 'Industry growth is known', res(13)], [14, 'Penetration leaves room to grow', res(14)], [15, 'Competition is not destroying price', res(15)], [16, 'Entry barriers are meaningful', res(16)], [17, 'Substitution risk is assessed and low', res(17)], [18, 'Regulatory risk is assessed and low', res(18)],
      [19, 'Cycle position is assessed', done(f.macro && text(f.macro.phase), f.macro && f.macro.phase)],
      [20, 'Three key macro variables are listed', done(f.macro && (f.macro.keyVariables || []).length >= 3, f.macro && (f.macro.keyVariables || []).slice(0, 3).join(', '))],
      [21, 'Currency exposure is known', res(21)], [22, 'Commodity exposure is known', res(22)]]);
    g('Management and governance', [
      [23, 'Promoter holding trend is stable', t(f.promoterChg1y, x => x > -2, pc(f.promoterChg1y) + ' in a year')],
      [24, 'Pledge is low or nil', t(f.pledgePct, x => x < 5, num(f.pledgePct, 1, '%'))],
      [25, 'Past guidance was mostly met', res(25)],
      [26, 'Capital allocation has earned returns', t(f.incrementalRoce, x => x >= 12, 'incremental ROCE ' + num(f.incrementalRoce, 1, '%'))],
      [27, 'Related-party dealings are small', res(27)], [28, 'Pay is reasonable', res(28)], [29, 'Independent directors are credible', res(29)], [30, 'No sudden CFO or auditor exits', res(30)], [31, 'No serious regulatory orders', res(31)], [32, 'Minority shareholders have been treated fairly', res(32)]]);
    g('Accounts', [
      [33, 'Audit opinion is clean', f.auditorFlag === true ? a(false, f.auditorNote) : res(33)], [34, 'Key audit matters are understood', res(34)], [35, 'CARO shows no defaults', res(35)], [36, 'Accounting policy changes are understood', res(36)],
      [37, 'Other income is not propping up profit (under 15% of PBT)', t(oi, x => x < 15, num(oi, 0, '% of PBT'))],
      [38, 'Tax rate is explainable', isN(f.taxRate) ? a(f.taxRate >= 20 || !!text(f.taxExemption), num(f.taxRate, 0, '%') + (f.taxExemption ? ' \u00b7 ' + f.taxExemption : '')) : a(null)],
      [39, 'No repeated exceptional items', res(39)],
      [40, 'Receivable days are steady', isN(f.debtorDays) && isN(f.debtorDays3yAvg) ? a(f.debtorDays <= f.debtorDays3yAvg * 1.15, num(f.debtorDays, 0) + ' vs ' + num(f.debtorDays3yAvg, 0)) : a(null)],
      [41, 'Inventory days are steady', isN(f.inventoryDays) && isN(f.inventoryDays3yAvg) ? a(f.inventoryDays <= f.inventoryDays3yAvg * 1.15, num(f.inventoryDays, 0) + ' vs ' + num(f.inventoryDays3yAvg, 0)) : a(null)],
      [42, 'CFO matches PAT over five years', t(f.cfoPat5y, x => x >= 0.8, num(f.cfoPat5y * 100, 0, '%'))],
      [43, 'Free cash flow is positive over five years', t(f.fcf5yCr, x => x > 0, cr(f.fcf5yCr))],
      [44, 'Contingent liabilities are tolerable (under 25% of net worth)', t(f.contingentPctNW, x => x < 25, num(f.contingentPctNW, 0, '%'))],
      [45, 'Goodwill is supported', res(45)],
      [46, 'Capital work in progress is moving (under 30% of gross block)', t(f.cwipPctGrossBlock, x => x < 30, num(f.cwipPctGrossBlock, 0, '%'))],
      [47, 'Interest income is consistent with cash', res(47)]]);
    g('Ratios', [
      [48, 'Sales CAGR computed for 3 and 5 years', done(isN(f.salesCagr3y) && isN(f.salesCagr5y), num(f.salesCagr3y, 1, '%') + ' / ' + num(f.salesCagr5y, 1, '%'))],
      [49, 'EPS CAGR computed', done(isN(f.epsCagr5y), num(f.epsCagr5y, 1, '%'))],
      [50, 'Margins compared with history', done(isN(f.opm) && isN(f.opmAvg), num(f.opm, 1, '%') + ' vs ' + num(f.opmAvg, 1, '%'))],
      [51, 'Margins compared with peers', done(isN(f.opm) && isN(pm.opm), num(f.opm, 1, '%') + ' vs ' + num(pm.opm, 1, '%'))],
      [52, 'ROE decomposed by DuPont', done(isN(f.npm) && isN(f.assetTurnover) && isN(f.roe), 'see \u201cDeeper ratios\u201d')],
      [53, 'ROCE exceeds the cost of capital', v && isN(f.roce) && !fin ? a(f.roce > (v.dcf ? v.dcf.wacc : v.ke), num(f.roce, 1, '%') + ' vs ' + num(v.dcf ? v.dcf.wacc : v.ke, 1, '%')) : fin && v && isN(f.roe) ? a(f.roe > v.ke, 'ROE ' + num(f.roe, 1, '%') + ' vs ' + num(v.ke, 1, '%')) : a(null)],
      [54, 'Incremental ROCE checked', done(isN(f.incrementalRoce), num(f.incrementalRoce, 1, '%'))],
      [55, 'Debt to equity acceptable', fin ? a(null, 'lender: use capital adequacy') : t(f.de, x => x < 1, num(f.de, 2))],
      [56, 'Interest cover acceptable', fin ? a(null, 'lender') : t(f.intCover, x => x > 4, num(f.intCover, 1, '\u00d7'))],
      [57, 'Debt maturities are covered', res(57)],
      [58, 'Dilution history checked', t(f.sharesChg5yPct, x => x < 10, pc(f.sharesChg5yPct) + ' shares in 5 years')],
      [59, 'Credit rating rationale read', res(59)]]);
    g('Valuation', [
      [60, 'PE compared with own history', done(isN(f.pe) && isN(f.pe5yMedian), num(f.pe, 1) + ' vs ' + num(f.pe5yMedian, 1))],
      [61, 'PE compared with peer median', done(isN(f.pe) && isN(pm.pe), num(f.pe, 1) + ' vs ' + num(pm.pe, 1))],
      [62, 'PE compared with the index', done(isN(f.pe), num(f.pe, 1) + ' vs Nifty ' + num((f.macro && f.macro.niftyPe) || 20.7, 1))],
      [63, 'EV/EBITDA checked', fin ? a(null, 'not used for lenders') : done(isN(f.evEbitda), num(f.evEbitda, 1))],
      [64, 'PB checked against ROE', done(isN(f.pb) && isN(valTop), num(f.pb, 2) + ' vs justified ' + num(valTop, 2))],
      [65, 'At least two methods used', done(v && v.methods.length >= 2, v ? v.methods.join(', ') : '')],
      [66, 'Key assumptions written down', done(v && (v.dcf || text(f.valuation && f.valuation.note)), 'see the valuation section')],
      [67, 'Sensitivity table built', done(v && v.dcf)], [68, 'Reverse DCF done', done(v && v.dcf, v && v.dcf && isN(v.dcf.reverse) ? 'price needs ' + num(v.dcf.reverse, 1, '%') + ' growth' : '')],
      [69, 'Three scenarios with probabilities', done(!!(f.valuation && f.valuation.bear && f.valuation.base && f.valuation.bull))],
      [70, 'Margin of safety measured', done(v && isN(v.mos), v && isN(v.mos) ? pc(v.mos) : '')],
      [71, 'Expected return beats the cost of equity', v && isN(R.er) ? a(R.er > v.ke, pc(R.er) + ' vs ' + num(v.ke, 1, '%')) : a(null)]]);
    g('Documents and news', [
      [72, 'Three annual reports read', you()], [73, 'Last four concall transcripts read', you()], [74, 'Latest investor presentation read', you()],
      [75, 'Shareholding pattern reviewed', done(isN(f.promoterPct), 'promoter ' + num(f.promoterPct, 1, '%'))],
      [76, 'Insider trades reviewed', res(76)],
      [77, 'Exchange announcements for 12 months scanned', you('the report covers 30 days of news')],
      [78, 'Rating changes checked', done(text(f.creditRating) || text(f.creditRatingTrend), f.creditRating || f.creditRatingTrend)],
      [79, 'Litigation searched', res(79)],
      [80, 'Next results date noted', done(text(f.nextResultDate), f.nextResultDate)],
      [81, 'News verified from primary sources', you()]]);
    g('Technical', [
      [82, 'Monthly trend identified', done(true, 'Coppock ' + (T.coppockRising ? 'rising' : 'falling'))],
      [83, 'Weekly trend identified', done(true, l ? 'stage ' + l.stage + ' (' + l.stageName + ')' : trend(T.price > T.wk20e))],
      [84, 'Daily setup identified', R.setup ? a(true, R.setup) : a(null, 'no setup named today')],
      [85, 'Support levels marked', done(T.supports.length > 0, T.supports[0] && rs(T.supports[0].p))],
      [86, 'Resistance levels marked', done(T.resists.length > 0, T.resists[0] && rs(T.resists[0].p))],
      [87, 'Volume confirms', a(T.volRatio >= 1.2 ? true : T.volRatio < 0.8 ? false : null, num(T.volRatio, 2, '\u00d7') + ' average')],
      [88, 'Relative strength checked (beating the Nifty over 6 months)', t(T.rs26, x => x > 0, pc(T.rs26))],
      [89, 'Not excessively extended (under 25% above the 200-DMA)', t(T.ext200, x => x < 25, pc(T.ext200))],
      [90, 'Entry trigger written', done(plan || (R.plan && R.plan.amount), plan ? rs(plan.entry) : 'see the plan')],
      [91, 'Stop or review level written', done(isN(stop), rs(stop))],
      [92, 'Reward to risk at least 2 for trades', goal === 'lt' ? a(null, 'not used for long-term holdings') : plan && plan.best ? a(plan.best.rr >= 2, num(plan.best.rr, 1) + ':1') : a(null)]]);
    g('Risk and report', [
      [93, 'Position size calculated', done(isN(sizeValue) || goal === 'id', isN(sizeValue) ? rs(sizeValue) : '')],
      [94, 'Sector limit respected (25%)', you('check your own portfolio')],
      [95, 'Liquidity allows exit (position under 2% of a day\u2019s traded value)', isN(traded) && isN(sizeValue) ? a(sizeValue < 0.02 * traded, num(sizeValue / traded * 100, 3, '%') + ' of a day') : a(null)],
      [96, 'Bear-case loss is bearable', you(isN(bear) && isN(sizeValue) && bear < T.price ? 'bear case costs ' + rs(sizeValue * (1 - bear / T.price)) : 'decide this before buying')],
      [97, 'Kill criteria written', done((f.killCriteria || []).length || R.killers.length, 'see Risks and Killers')],
      [98, 'Holding period stated', a(true, { lt: '3 years or more', st: '1\u20136 months', sw: '2 days to 3 weeks', id: 'one session' }[goal])],
      [99, 'Tax effect considered', a(true, goal === 'lt' ? '12.5% above \u20b91.25 lakh a year after 12 months' : goal === 'id' ? 'taxed as speculative business income' : '20% if held 12 months or less')],
      [100, 'Conflicts of interest disclosed', you('needed if you pass this report to others')]]);
    const items = G.flatMap(x => x.items), y = items.filter(x => x.ok === true).length, no = items.filter(x => x.ok === false).length;
    return { id: 'r-100', nav: '100 questions', title: 'The 100-question checklist', note: '<b class="big">' + y + '<small>/100</small></b> yes \u00b7 ' + no + ' no \u00b7 ' + (items.length - y - no) + ' open (your judgement or your reading)', groups: G, parts: G.map(x => { const yy = x.items.filter(i => i.ok === true).length, nn = x.items.filter(i => i.ok === false).length; return { fold: { open: nn > 0, summary: x.name + ' \u2014 ' + yy + ' yes, ' + nn + ' no, ' + (x.items.length - yy - nn) + ' open', parts: [{ checks: x.items.map(i => ({ label: i.n + '. ' + i.label, ok: i.ok, value: i.value })) }] } }; }) };
  }

  // ============================================================ discipline and follow-up (handbook ch.41, 44, 45; volume mistake lists)
  const MISTAKES = {
    lt: ['Buying a screen\u2019s list without reading the documents and the kill-list', 'One mega-screen with 15 filters \u2014 6 to 9 strong ones beat 15 weak ones', 'Ignoring the base year: growth off a COVID-depressed base flatters everything', 'Averaging down below the 200-DMA with a broken thesis', 'Paying peak multiples on peak margins; value cyclicals on 5-year average earnings', 'Treating a falling price as a buying chance without re-running the forensic checks', 'Ten indicators saying the same thing; use three or four from different families', 'Selling a strong multi-month trend only because RSI is above 70', 'Exiting on one daily candle while the weekly trend is up', 'Holding a position with no pre-decided exit level', 'Trusting a breakout without above-average volume', 'Tuning indicator settings until the past looks perfect', 'Acting on divergence alone without price confirmation', 'Moving the stop further away', 'Buying while the Nifty is in a confirmed downtrend', 'Keeping no journal and never reviewing'],
    st: ['Buying the story before the numbers confirm it', 'Entering one or two days before a result', 'Holding through a quarter that broke the streak', 'Trusting profit growth that came from other income or one-offs', 'Moving the stop further away', 'Buying while the Nifty is in a confirmed downtrend', 'Keeping no journal and never reviewing'],
    sw: ['Trading without a trigger', 'Placing the stop after the entry, or not at all', 'Averaging down a two-week trade', 'Holding a trade that has not moved in 10\u201315 sessions', 'Running more than 4\u20136 positions that are really one trade', 'Buying a breakout on thin volume', 'Keeping no journal and never reviewing'],
    id: ['Trading the first five minutes blind', 'No hard stop, or widening it', 'Revenge trading after a loss', 'Carrying past the square-off time', 'Exceeding the daily loss limit', 'Trading illiquid names', 'Keeping no journal and never reviewing']
  };
  function disciplineSection(goal, T, f0, R, opt) {
    const f = f0 || {}, cap = opt.capital;
    const small = isN(f.mcapCr) && f.mcapCr < 17000;
    const off = T.offHigh / 100;
    const parts = [
      { h: 'Portfolio limits at ' + rs(cap) }, { table: { head: ['Limit', 'Suggested', 'In rupees'], rows: [
        ['One stock at cost' + (small ? ' (small company)' : ''), small ? '2% to 5%' : '5% to 10%', rs(cap * (small ? 0.02 : 0.05)) + ' \u2013 ' + rs(cap * (small ? 0.05 : 0.1))],
        ['One sector', '25%', rs(cap * 0.25)], ['Number of long-term stocks', '12 to 25', '\u2014'], ['Risk per trade', '0.5% to 1%', rs(cap * 0.005) + ' \u2013 ' + rs(cap * 0.01)], ['Total open trade risk', '5% to 6%', rs(cap * 0.05) + ' \u2013 ' + rs(cap * 0.06)]] } },
      { p: 'This stock is ' + num(T.offHigh, 1, '%') + ' below its 52-week high; getting back there needs a gain of ' + num(off < 1 ? off / (1 - off) * 100 : null, 1, '%') + '. A 50% loss needs a 100% gain.' }];
    if (goal === 'lt' || goal === 'st') {
      const q = f.q || {};
      const red = R.killers.some(k => k.status === 'fail'), amber = q.streakBroken === true || q.patYoY < 0 || T.price < T.dma200;
      const light = red ? 'Red \u2014 exit according to plan, without waiting for break-even' : amber ? 'Amber \u2014 do not add; watch the next quarter' : 'Green \u2014 hold; add within limits if price is in the zone';
      parts.push({ h: 'Monitoring sheet (fill it every quarter)' }, { p: 'Today\u2019s traffic light: ' + light + '.' }, { table: { head: ['Item', 'Now', 'Act if'], rows: [
        ['Sales growth', goal === 'st' ? pc(q.salesYoY) + ' YoY' : pc(f.salesCagr3y) + ' a year over 3 years', 'it falls short of your thesis'],
        ['Operating margin', num(goal === 'st' ? q.opm : f.opm, 1, '%'), 'it contracts for two quarters'],
        ['Receivable and inventory days', num(f.debtorDays, 0) + ' / ' + num(f.inventoryDays, 0), 'they rise steadily'],
        ['Net debt', cr(f.netDebtCr), 'it grows faster than profit'],
        ['Promoter holding and pledge', num(f.promoterPct, 1, '%') + ' / ' + num(f.pledgePct, 1, '%'), 'holding falls or pledge rises'],
        ['Guidance kept', (f.dd && f.dd[25] && (Array.isArray(f.dd[25]) ? f.dd[25][1] : f.dd[25].e)) || '\u2014', 'two misses in a row'],
        ['Price against the 200-day average', pc(T.ext200), 'a weekly close below it']] } });
      if (Array.isArray(f.monitor) && f.monitor.length) parts.push({ h: 'Watch next' }, { list: f.monitor });
    }
    parts.push({ fold: { summary: 'Common mistakes for this horizon', parts: [{ list: MISTAKES[goal] }] } });
    parts.push({ fold: { summary: 'Behavioural traps and how to counter them', parts: [{ table: { head: ['Bias', 'How it shows', 'Counter-measure'], rows: [['Confirmation', 'Reading only supportive news', 'Write the bear case first'], ['Anchoring', '\u201cIt was \u20b9900, so \u20b9500 is cheap\u201d', 'Value it from today\u2019s facts'], ['Loss aversion', 'Holding losers, selling winners', 'Pre-set stops and kill criteria'], ['Recency', 'Projecting last year\u2019s growth for ever', 'Use full-cycle averages'], ['Herding', 'Buying because everyone is', 'Require your own thesis'], ['Overconfidence', 'Oversized positions', 'Position limits'], ['Sunk cost', 'Averaging down to \u201crecover\u201d', 'Ask: would I buy this today?'], ['Narrative', 'A great story replaces numbers', 'No numbers, no purchase'], ['Price illusion', '\u201cA \u20b920 share is cheaper than a \u20b92,000 one\u201d', 'Compare market cap and multiples']] } }] } });
    parts.push({ fold: { summary: 'Manipulation patterns to recognise', parts: [{ list: ['A small, illiquid stock rising daily on tiny volume with upper circuits', 'Sudden social-media or message-group tips with targets and urgency', 'A name change into a fashionable theme without revenue to match', 'Huge orders announced from unknown clients', 'Frequent preferential allotments, then a price surge, then insider selling'] }] } });
    parts.push({ fold: { summary: 'Decision journal \u2014 record this today', parts: [{ table: { head: ['Field', 'Entry'], rows: [['Date and price', T.date + ' at ' + rs(T.price)], ['Verdict and target', R.verdict.label], ['Three reasons', (f.thesisFor || []).slice(0, 3).join(' \u00b7 ') || 'write them'], ['What would prove me wrong', (f.killCriteria || []).slice(0, 2).join(' \u00b7 ') || 'write it'], ['Emotion at the time', 'calm, excited or afraid of missing out?'], ['Outcome after 3, 6, 12 months', 'fill in later'], ['Lesson', 'fill in later']] } }] } });
    return { id: 'r-dis', nav: 'Discipline', title: 'Portfolio, monitoring and discipline', note: 'Handbook chapters 41, 44 and 45', parts };
  }

  // ============================================================ entry points
  const M = {};
  M.price = (goal, x) => {
    const I = root.IND, F = root.FRAME, o = { patterns: [] };
    try { const tfs = goal === 'lt' ? ['weekly'] : goal === 'st' ? ['weekly', 'daily'] : ['daily']; tfs.forEach(tf => o.patterns.push(...chartPatterns(tf === 'weekly' ? x.weekly : x.daily, tf, I))); } catch (e) { }
    try { o.fib = fib(goal === 'lt' ? x.weekly : x.daily, goal === 'lt' ? 'weekly' : 'daily'); } catch (e) { }
    try { o.risk = risk(x.daily, x.weekly, x.nifty); } catch (e) { }
    try { if (goal === 'lt') o.long = longFrame(x.weekly, I, F); } catch (e) { }
    return o;
  };
  /* Returns { study: sections placed after the plan, tail: sections placed near the end }. */
  M.sections = (goal, c) => {
    const { T, f, R, px, opt } = c;
    const fin = f && ['bank', 'nbfc', 'insurer'].includes(f.type);
    const tryq = fn => { try { return fn(); } catch (e) { return null; } };
    const v = goal === 'lt' ? tryq(() => valuation(T, f, px && px.risk)) : null;
    const study = [], tail = [];
    const put = (arr, fn) => { const s = tryq(fn); if (s) arr.push(s); };
    if (goal === 'lt') { put(study, () => ratioSection(goal, f)); put(study, () => valSection(v, f)); put(study, () => peerSection(f)); put(study, () => sectorSection(f)); put(study, () => forensicSection(f, fin)); put(study, () => macroSection(f)); put(study, () => longSection(px, T)); }
    if (goal === 'st') { put(study, () => ratioSection(goal, f)); put(study, () => peerSection(f)); put(study, () => sectorSection(f)); put(study, () => forensicSection(f, fin)); put(study, () => macroSection(f)); }
    put(study, () => chartSection(px, T)); put(study, () => riskSection(px));
    if (goal === 'lt' || goal === 'st') put(tail, () => checklist100(goal, T, f, R, px, v));
    put(tail, () => disciplineSection(goal, T, f, R, opt));
    return { study, tail, valuation: v };
  };
  M.text = s => {
    const L = ['', '## ' + s.title];
    const walk = parts => parts.forEach(p => {
      if (p.h) L.push('', '### ' + p.h);
      if (p.p) L.push(p.p);
      if (p.muted) L.push(p.muted);
      if (p.list) p.list.forEach(x => L.push('- ' + x));
      if (p.checks) p.checks.forEach(x => L.push('- [' + (x.ok === true ? 'x' : x.ok === false ? ' ' : '?') + '] ' + x.label + (x.value ? ' \u2014 ' + x.value : '')));
      if (p.table) { L.push(p.table.head.join(' | ')); p.table.rows.forEach(r => L.push(r.join(' | '))); }
      if (p.fold) { L.push('', '### ' + p.fold.summary); walk(p.fold.parts); }
    });
    walk(s.parts);
    return L.join('\n');
  };
  M.DD = DD; M.FLAGS = FLAGS;
  M._ = { chartPatterns, fib, risk, longFrame, valuation, beneish, redFlags, checklist100 };
  if (typeof module !== 'undefined') module.exports = M;
  else root.MORE = M;
})(typeof window !== 'undefined' ? window : globalThis);
