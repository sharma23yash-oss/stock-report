/* Indicator maths for the stock report page.
   Every function takes plain arrays (oldest first) and returns arrays of the
   same length, with null where there is not enough history yet. */
(function (root) {
  const I = {};
  const isN = x => typeof x === 'number' && isFinite(x);

  // first index from which `n` consecutive numbers exist
  function startOf(a, n) {
    let run = 0;
    for (let i = 0; i < a.length; i++) {
      run = isN(a[i]) ? run + 1 : 0;
      if (run === n) return i - n + 1;
    }
    return -1;
  }

  I.sma = (a, n) => {
    const o = Array(a.length).fill(null);
    let s = 0, cnt = 0;
    for (let i = 0; i < a.length; i++) {
      if (!isN(a[i])) { s = 0; cnt = 0; continue; }
      s += a[i]; cnt++;
      if (cnt > n) { s -= a[i - n]; cnt = n; }
      if (cnt === n) o[i] = s / n;
    }
    return o;
  };

  I.ema = (a, n) => {
    const o = Array(a.length).fill(null);
    const st = startOf(a, n);
    if (st < 0) return o;
    let s = 0;
    for (let i = st; i < st + n; i++) s += a[i];
    let prev = s / n, k = 2 / (n + 1);
    o[st + n - 1] = prev;
    for (let i = st + n; i < a.length; i++) {
      if (!isN(a[i])) continue;
      prev = prev + k * (a[i] - prev);
      o[i] = prev;
    }
    return o;
  };

  // Wilder smoothing (RMA), seeded with a simple average
  I.rma = (a, n) => {
    const o = Array(a.length).fill(null);
    const st = startOf(a, n);
    if (st < 0) return o;
    let s = 0;
    for (let i = st; i < st + n; i++) s += a[i];
    let prev = s / n;
    o[st + n - 1] = prev;
    for (let i = st + n; i < a.length; i++) {
      if (!isN(a[i])) continue;
      prev = (prev * (n - 1) + a[i]) / n;
      o[i] = prev;
    }
    return o;
  };

  I.wma = (a, n) => {
    const o = Array(a.length).fill(null);
    const den = n * (n + 1) / 2;
    for (let i = n - 1; i < a.length; i++) {
      let s = 0, ok = true;
      for (let j = 0; j < n; j++) {
        const x = a[i - n + 1 + j];
        if (!isN(x)) { ok = false; break; }
        s += x * (j + 1);
      }
      if (ok) o[i] = s / den;
    }
    return o;
  };

  I.stdev = (a, n) => {
    const m = I.sma(a, n), o = Array(a.length).fill(null);
    for (let i = n - 1; i < a.length; i++) {
      if (m[i] === null) continue;
      let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2;
      o[i] = Math.sqrt(s / n);
    }
    return o;
  };

  I.highest = (a, n) => a.map((_, i) => i < n - 1 ? null : Math.max(...a.slice(i - n + 1, i + 1)));
  I.lowest = (a, n) => a.map((_, i) => i < n - 1 ? null : Math.min(...a.slice(i - n + 1, i + 1)));

  I.roc = (a, n) => a.map((x, i) => i >= n && isN(a[i - n]) && a[i - n] !== 0 && isN(x) ? (x / a[i - n] - 1) * 100 : null);

  I.rsi = (c, n = 14) => {
    const o = Array(c.length).fill(null);
    if (c.length <= n) return o;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) {
      const d = c[i] - c[i - 1];
      if (d > 0) g += d; else l -= d;
    }
    g /= n; l /= n;
    o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (let i = n + 1; i < c.length; i++) {
      const d = c[i] - c[i - 1];
      g = (g * (n - 1) + Math.max(d, 0)) / n;
      l = (l * (n - 1) + Math.max(-d, 0)) / n;
      o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    }
    return o;
  };

  I.macd = (c, f = 12, s = 26, sig = 9) => {
    const ef = I.ema(c, f), es = I.ema(c, s);
    const m = c.map((_, i) => ef[i] !== null && es[i] !== null ? ef[i] - es[i] : null);
    const sg = I.ema(m, sig);
    return { macd: m, signal: sg, hist: m.map((x, i) => x !== null && sg[i] !== null ? x - sg[i] : null) };
  };

  I.tr = b => b.map((x, i) => i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c)));
  I.atr = (b, n = 14) => I.rma(I.tr(b), n);

  I.adx = (b, n = 14) => {
    const len = b.length, pdm = Array(len).fill(0), mdm = Array(len).fill(0), tr = I.tr(b);
    for (let i = 1; i < len; i++) {
      const up = b[i].h - b[i - 1].h, dn = b[i - 1].l - b[i].l;
      pdm[i] = up > dn && up > 0 ? up : 0;
      mdm[i] = dn > up && dn > 0 ? dn : 0;
    }
    const sTR = Array(len).fill(null), sP = Array(len).fill(null), sM = Array(len).fill(null);
    const pdi = Array(len).fill(null), mdi = Array(len).fill(null), dx = Array(len).fill(null), adx = Array(len).fill(null);
    if (len <= n) return { adx, pdi, mdi };
    let a = 0, p = 0, m = 0;
    for (let i = 1; i <= n; i++) { a += tr[i]; p += pdm[i]; m += mdm[i]; }
    sTR[n] = a; sP[n] = p; sM[n] = m;
    for (let i = n + 1; i < len; i++) {
      sTR[i] = sTR[i - 1] - sTR[i - 1] / n + tr[i];
      sP[i] = sP[i - 1] - sP[i - 1] / n + pdm[i];
      sM[i] = sM[i - 1] - sM[i - 1] / n + mdm[i];
    }
    for (let i = n; i < len; i++) {
      if (!sTR[i]) continue;
      pdi[i] = 100 * sP[i] / sTR[i];
      mdi[i] = 100 * sM[i] / sTR[i];
      const s = pdi[i] + mdi[i];
      dx[i] = s === 0 ? 0 : 100 * Math.abs(pdi[i] - mdi[i]) / s;
    }
    const adxS = I.rma(dx, n);
    for (let i = 0; i < len; i++) adx[i] = adxS[i];
    return { adx, pdi, mdi };
  };

  // SuperTrend: dir 1 = up (line below price, "green"), -1 = down
  I.supertrend = (b, n = 10, mult = 3) => {
    const atr = I.atr(b, n), len = b.length;
    const line = Array(len).fill(null), dir = Array(len).fill(null);
    let fu = null, fl = null, d = 1;
    for (let i = 0; i < len; i++) {
      if (atr[i] === null) continue;
      const hl2 = (b[i].h + b[i].l) / 2, bu = hl2 + mult * atr[i], bl = hl2 - mult * atr[i];
      const pc = i > 0 ? b[i - 1].c : b[i].c;
      const nfu = fu === null || bu < fu || pc > fu ? bu : fu;
      const nfl = fl === null || bl > fl || pc < fl ? bl : fl;
      if (fu === null) d = b[i].c >= hl2 ? 1 : -1;
      else if (d === -1 && b[i].c > nfu) d = 1;
      else if (d === 1 && b[i].c < nfl) d = -1;
      fu = nfu; fl = nfl;
      dir[i] = d; line[i] = d === 1 ? fl : fu;
    }
    return { line, dir };
  };

  I.bollinger = (c, n = 20, k = 2) => {
    const mid = I.sma(c, n), sd = I.stdev(c, n);
    const up = mid.map((m, i) => m === null ? null : m + k * sd[i]);
    const lo = mid.map((m, i) => m === null ? null : m - k * sd[i]);
    return { mid, up, lo, bw: mid.map((m, i) => m ? (up[i] - lo[i]) / m * 100 : null) };
  };

  I.keltner = (b, n = 20, an = 10, k = 2) => {
    const mid = I.ema(b.map(x => x.c), n), atr = I.atr(b, an);
    return {
      mid,
      up: mid.map((m, i) => m !== null && atr[i] !== null ? m + k * atr[i] : null),
      lo: mid.map((m, i) => m !== null && atr[i] !== null ? m - k * atr[i] : null)
    };
  };

  I.obv = b => {
    const o = []; let s = 0;
    b.forEach((x, i) => { if (i > 0) s += x.c > b[i - 1].c ? x.v : x.c < b[i - 1].c ? -x.v : 0; o.push(s); });
    return o;
  };

  I.cmf = (b, n = 20) => b.map((_, i) => {
    if (i < n - 1) return null;
    let mv = 0, vv = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const x = b[j], r = x.h - x.l;
      mv += r ? ((x.c - x.l) - (x.h - x.c)) / r * x.v : 0;
      vv += x.v;
    }
    return vv ? mv / vv : null;
  });

  I.mfi = (b, n = 14) => {
    const tp = b.map(x => (x.h + x.l + x.c) / 3);
    return b.map((_, i) => {
      if (i < n) return null;
      let p = 0, m = 0;
      for (let j = i - n + 1; j <= i; j++) {
        const f = tp[j] * b[j].v;
        if (tp[j] > tp[j - 1]) p += f; else if (tp[j] < tp[j - 1]) m += f;
      }
      return m === 0 ? 100 : 100 - 100 / (1 + p / m);
    });
  };

  I.donchian = (b, n = 20) => {
    const hi = I.highest(b.map(x => x.h), n), lo = I.lowest(b.map(x => x.l), n);
    return { hi, lo, mid: hi.map((h, i) => h === null ? null : (h + lo[i]) / 2) };
  };

  I.aroon = (b, n = 25) => {
    const up = Array(b.length).fill(null), dn = Array(b.length).fill(null);
    for (let i = n; i < b.length; i++) {
      let hi = -Infinity, lo = Infinity, hiI = 0, loI = 0;
      for (let j = i - n; j <= i; j++) {
        if (b[j].h >= hi) { hi = b[j].h; hiI = j; }
        if (b[j].l <= lo) { lo = b[j].l; loI = j; }
      }
      up[i] = 100 * (n - (i - hiI)) / n;
      dn[i] = 100 * (n - (i - loI)) / n;
    }
    return { up, dn, osc: up.map((u, i) => u === null ? null : u - dn[i]) };
  };

  // Ichimoku: cloud "now" uses the spans computed 26 bars ago
  I.ichimoku = (b, t = 9, k = 26, s = 52) => {
    const H = b.map(x => x.h), L = b.map(x => x.l);
    const mid = n => H.map((_, i) => i < n - 1 ? null : (Math.max(...H.slice(i - n + 1, i + 1)) + Math.min(...L.slice(i - n + 1, i + 1))) / 2);
    const ten = mid(t), kij = mid(k), sb = mid(s);
    const sa = ten.map((x, i) => x !== null && kij[i] !== null ? (x + kij[i]) / 2 : null);
    const len = b.length;
    const cloudA = Array(len).fill(null), cloudB = Array(len).fill(null);
    for (let i = k; i < len; i++) { cloudA[i] = sa[i - k]; cloudB[i] = sb[i - k]; }
    return { tenkan: ten, kijun: kij, cloudA, cloudB, nextA: sa[len - 1], nextB: sb[len - 1] };
  };

  I.stochRsi = (c, rn = 14, sn = 14, kS = 3, dS = 3) => {
    const r = I.rsi(c, rn);
    const st = r.map((x, i) => {
      if (x === null || i < rn + sn - 1) return null;
      const w = r.slice(i - sn + 1, i + 1);
      const mn = Math.min(...w), mx = Math.max(...w);
      return mx === mn ? 50 : (x - mn) / (mx - mn) * 100;
    });
    const k = I.sma(st, kS);
    return { k, d: I.sma(k, dS) };
  };

  I.kst = c => {
    const r = (n, s) => I.sma(I.roc(c, n), s);
    const a = r(10, 10), b = r(15, 10), d = r(20, 10), e = r(30, 15);
    const k = c.map((_, i) => [a[i], b[i], d[i], e[i]].every(isN) ? a[i] + 2 * b[i] + 3 * d[i] + 4 * e[i] : null);
    return { kst: k, signal: I.sma(k, 9) };
  };

  I.coppock = c => {
    const r14 = I.roc(c, 14), r11 = I.roc(c, 11);
    return I.wma(c.map((_, i) => isN(r14[i]) && isN(r11[i]) ? r14[i] + r11[i] : null), 10);
  };

  I.trix = (c, n = 15, sig = 9) => {
    const e3 = I.ema(I.ema(I.ema(c, n), n), n);
    const t = e3.map((x, i) => i > 0 && isN(x) && isN(e3[i - 1]) ? (x / e3[i - 1] - 1) * 100 : null);
    return { trix: t, signal: I.ema(t, sig) };
  };

  // Negative / positive volume index (start 1000)
  I.nviPvi = b => {
    const nvi = [1000], pvi = [1000];
    for (let i = 1; i < b.length; i++) {
      const ch = b[i].c / b[i - 1].c - 1;
      nvi.push(b[i].v < b[i - 1].v ? nvi[i - 1] * (1 + ch) : nvi[i - 1]);
      pvi.push(b[i].v > b[i - 1].v ? pvi[i - 1] * (1 + ch) : pvi[i - 1]);
    }
    return { nvi, pvi };
  };

  I.ulcer = (c, n = 14) => c.map((_, i) => {
    if (i < 2 * n - 2) return null;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const mx = Math.max(...c.slice(j - n + 1, j + 1));
      s += (100 * (c[j] - mx) / mx) ** 2;
    }
    return Math.sqrt(s / n);
  });

  // Regression channel on log prices: where the last close sits, in standard deviations
  I.regChannel = (c, n) => {
    if (c.length < n) return null;
    const y = c.slice(-n).map(Math.log), xm = (n - 1) / 2, ym = y.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0;
    y.forEach((v, i) => { sxy += (i - xm) * (v - ym); sxx += (i - xm) ** 2; });
    const slope = sxy / sxx, icp = ym - slope * xm;
    const res = y.map((v, i) => v - (icp + slope * i));
    const sd = Math.sqrt(res.reduce((a, r) => a + r * r, 0) / n);
    const fit = icp + slope * (n - 1);
    return {
      z: sd ? res[n - 1] / sd : 0,
      mid: Math.exp(fit), up: Math.exp(fit + 2 * sd), lo: Math.exp(fit - 2 * sd),
      annualPct: (Math.exp(slope) - 1) * 100
    };
  };

  I.corr = (a, b) => {
    const n = Math.min(a.length, b.length);
    if (n < 5) return null;
    const x = a.slice(-n), y = b.slice(-n);
    const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  };

  I.chop = (b, n = 14) => {
    const tr = I.tr(b);
    return b.map((_, i) => {
      if (i < n) return null;
      let s = 0, hi = -Infinity, lo = Infinity;
      for (let j = i - n + 1; j <= i; j++) { s += tr[j]; hi = Math.max(hi, b[j].h); lo = Math.min(lo, b[j].l); }
      return hi > lo ? 100 * Math.log10(s / (hi - lo)) / Math.log10(n) : null;
    });
  };

  I.hv = (c, n = 20, per = 252) => {
    if (c.length < n + 1) return null;
    const r = [];
    for (let i = c.length - n; i < c.length; i++) r.push(Math.log(c[i] / c[i - 1]));
    const m = r.reduce((a, b) => a + b, 0) / n;
    return Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)) * Math.sqrt(per) * 100;
  };

  I.heikin = b => {
    const o = [];
    b.forEach((x, i) => {
      const c = (x.o + x.h + x.l + x.c) / 4;
      const op = i ? (o[i - 1].o + o[i - 1].c) / 2 : (x.o + x.c) / 2;
      o.push({ o: op, c, h: Math.max(x.h, op, c), l: Math.min(x.l, op, c) });
    });
    return o;
  };

  I.pivots = (h, l, c) => {
    const p = (h + l + c) / 3, r = h - l;
    const bc = (h + l) / 2, tc = 2 * p - bc;
    return {
      p, r1: 2 * p - l, s1: 2 * p - h, r2: p + r, s2: p - r, r3: h + 2 * (p - l), s3: l - 2 * (h - p),
      tc: Math.max(tc, bc), bc: Math.min(tc, bc), width: Math.abs(tc - bc) / p * 100
    };
  };

  // Swing highs / lows: bar k is higher (lower) than `w` bars on each side
  I.swings = (b, w = 3) => {
    const hi = [], lo = [];
    for (let i = w; i < b.length - w; i++) {
      let isH = true, isL = true;
      for (let j = i - w; j <= i + w; j++) {
        if (j === i) continue;
        if (b[j].h >= b[i].h) isH = false;
        if (b[j].l <= b[i].l) isL = false;
      }
      if (isH) hi.push({ i, p: b[i].h, t: b[i].t });
      if (isL) lo.push({ i, p: b[i].l, t: b[i].t });
    }
    return { hi, lo };
  };

  I.avwap = (b, from) => {
    let pv = 0, vv = 0;
    for (let i = from; i < b.length; i++) { const tp = (b[i].h + b[i].l + b[i].c) / 3; pv += tp * b[i].v; vv += b[i].v; }
    return vv ? pv / vv : null;
  };

  // Volume profile over the bars given: point of control and 70% value area
  I.volProfile = (b, bins = 24) => {
    const hi = Math.max(...b.map(x => x.h)), lo = Math.min(...b.map(x => x.l));
    if (!(hi > lo)) return null;
    const step = (hi - lo) / bins, vol = Array(bins).fill(0);
    b.forEach(x => {
      const a = Math.max(0, Math.floor((x.l - lo) / step)), z = Math.min(bins - 1, Math.floor((x.h - lo) / step));
      for (let k = a; k <= z; k++) vol[k] += x.v / (z - a + 1);
    });
    let poc = 0;
    vol.forEach((v, k) => { if (v > vol[poc]) poc = k; });
    const total = vol.reduce((s, v) => s + v, 0);
    let lw = poc, hg = poc, acc = vol[poc];
    while (acc < 0.7 * total && (lw > 0 || hg < bins - 1)) {
      const dn = lw > 0 ? vol[lw - 1] : -1, up = hg < bins - 1 ? vol[hg + 1] : -1;
      if (up >= dn) { hg++; acc += vol[hg]; } else { lw--; acc += vol[lw]; }
    }
    return { poc: lo + (poc + 0.5) * step, vah: lo + (hg + 1) * step, val: lo + lw * step };
  };

  I.elderImpulse = c => {
    const e = I.ema(c, 13), h = I.macd(c).hist, i = c.length - 1;
    if ([e[i], e[i - 1], h[i], h[i - 1]].some(x => !isN(x))) return null;
    const up = e[i] > e[i - 1], hu = h[i] > h[i - 1];
    return up && hu ? 'green' : !up && !hu ? 'red' : 'blue';
  };

  I.gmma = c => {
    const S = [3, 5, 8, 10, 12, 15].map(n => I.ema(c, n)), L = [30, 35, 40, 45, 50, 60].map(n => I.ema(c, n));
    const i = c.length - 1;
    const at = (g, k) => g.map(e => e[k]);
    const s = at(S, i), l = at(L, i), l3 = at(L, i - 3), s3 = at(S, i - 3);
    if ([...s, ...l, ...l3, ...s3].some(x => !isN(x))) return null;
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    return {
      shortAbove: Math.min(...s) > Math.max(...l),
      shortBelow: Math.max(...s) < Math.min(...l),
      longRising: avg(l) > avg(l3), shortRising: avg(s) > avg(s3)
    };
  };

  // Split-adjust bars using the weekly "adjusted close" factors: only large steps
  // (bonus issues, splits) are applied, so dividends do not shift price levels.
  I.splitSteps = weekly => {
    const steps = [];
    for (let i = 1; i < weekly.length; i++) {
      const f0 = weekly[i - 1].adj / weekly[i - 1].c, f1 = weekly[i].adj / weekly[i].c;
      if (!(f0 > 0 && f1 > 0)) continue;
      const r = f0 / f1;
      if (r < 0.93 || r > 1.08) steps.push({ t: weekly[i].t, prevT: weekly[i - 1].t, ratio: r });
    }
    return steps;
  };

  I.applySteps = (bars, steps, isDaily) => {
    if (!steps.length) return bars;
    return bars.map(x => {
      let f = 1;
      steps.forEach(s => {
        // weekly: bars dated before the step week; daily: bars before the split day
        if (isDaily ? x.t < s.day : x.t < s.t) f *= s.ratio;
      });
      return f === 1 ? x : { ...x, o: x.o * f, h: x.h * f, l: x.l * f, c: x.c * f, v: x.v / f, ...(x.adj ? { adj: x.adj } : {}) };
    });
  };

  if (typeof module !== 'undefined') module.exports = I;
  else root.IND = I;
})(typeof window !== 'undefined' ? window : globalThis);
