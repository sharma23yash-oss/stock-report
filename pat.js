/* Candlestick pattern scanner, numbered as in the Candlestick Pattern Encyclopedia (84 patterns).
   detect(bars, lookback) returns the patterns whose last candle falls in the last `lookback` bars. */
(function (root) {
  const P = {};

  // name, reliability stars (from the encyclopedia), timeframe group used by the volumes
  // groups: L = long-term (Vol 1), S = short-term positional (Vol 2), W = swing (Vol 3), I = intraday (Vol 4)
  P.META = {
    1: ['Hammer', 4, 'W'], 2: ['Inverted hammer', 3, 'W'], 3: ['Dragonfly doji', 3, 'W'], 4: ['Shooting star', 4, 'W'],
    5: ['Hanging man', 3, 'W'], 6: ['Gravestone doji', 3, 'W'], 7: ['Doji', 2, 'W'], 8: ['Long-legged doji', 2, 'W'],
    9: ['Spinning top', 2, 'W'], 10: ['High wave candle', 2, 'W'], 11: ['Rickshaw man', 2, 'W'], 12: ['Long shadow line', 3, 'W'],
    13: ['Short day', 1, 'W'], 14: ['Marubozu', 4, 'I'], 15: ['Long day', 3, 'I'], 16: ['Belt-hold line', 3, 'W'],
    17: ['Pin bar', 4, 'I'], 18: ['Engulfing', 4, 'W'], 19: ['Piercing line', 4, 'W'], 20: ['Harami', 3, 'W'],
    21: ['Harami cross', 4, 'W'], 22: ['Matching low', 3, 'S'], 23: ['Homing pigeon', 3, 'W'], 24: ['Tweezer', 3, 'W'],
    25: ['Kicker', 5, 'I'], 26: ['Kicking', 5, 'I'], 27: ['Meeting / counterattack lines', 3, 'W'], 28: ['Above / below the stomach', 3, 'W'],
    29: ['Dark cloud cover', 4, 'W'], 30: ['Matching high', 3, 'S'], 31: ['Descending hawk', 3, 'W'], 32: ['Morning star', 5, 'L'],
    33: ['Morning doji star', 5, 'L'], 34: ['Three white soldiers', 5, 'L'], 35: ['Three inside', 4, 'W'], 36: ['Three outside', 4, 'W'],
    37: ['Stick sandwich', 3, 'S'], 38: ['Unique three-river bottom', 3, 'S'], 39: ['Three stars in the south', 3, 'S'], 40: ['Abandoned baby', 5, 'L'], 41: ['Ladder bottom', 3, 'S'], 42: ['Concealing baby swallow', 4, 'S'],
    43: ['Three line strike', 3, 'W'], 44: ['Evening star', 5, 'L'], 45: ['Evening doji star', 5, 'L'], 46: ['Three black crows', 5, 'L'],
    47: ['Identical three crows', 4, 'S'], 48: ['Two crows', 3, 'W'], 49: ['Upside gap two crows', 3, 'S'], 50: ['Advance block', 3, 'S'],
    51: ['Deliberation', 3, 'S'], 52: ['Ladder top', 3, 'S'], 53: ['Rising three methods', 4, 'S'], 54: ['Falling three methods', 4, 'S'],
    55: ['Upside tasuki gap', 3, 'W'], 56: ['Downside tasuki gap', 3, 'W'], 57: ['Tasuki line', 2, 'W'], 58: ['Mat hold', 4, 'S'], 59: ['Rising window', 4, 'W'],
    60: ['Falling window', 4, 'W'], 61: ['Side-by-side white lines', 3, 'S'], 62: ['Separating lines', 3, 'W'], 63: ['On-neck / in-neck / thrusting', 3, 'W'],
    64: ['Gap three methods', 3, 'S'], 65: ['Price gapping play', 3, 'S'], 66: ['Dumpling top / fry-pan bottom', 3, 'L'], 67: ['Tower top / bottom', 3, 'S'], 68: ['Breakaway', 3, 'S'],
    69: ['Eight-ten-twelve new price lines', 2, 'S'], 70: ['Star', 2, 'L'], 71: ['San-zan (three mountains)', 4, 'L'], 72: ['San-sen (three rivers)', 4, 'L'],
    73: ['San-ku (three gaps)', 3, 'S'], 74: ['San-pei (three parallel lines)', 4, 'S'], 75: ['San-po (three methods)', 4, 'S'], 76: ['Master candle', 3, 'I'], 77: ['Inside bar', 3, 'I'], 78: ['Outside bar', 3, 'I'],
    79: ['Hikkake', 3, 'I'], 80: ['Heikin-ashi trend', 4, 'S'], 81: ['Renko bricks', 4, 'S'], 82: ['Fair value gap', 3, 'I'], 83: ['Order block', 3, 'I'], 84: ['Turtle soup', 3, 'I']
  };

  // Trade plan text per pattern (encyclopedia rules, shortened). Templates fill the rest.
  const T = {
    bullRev: ['Buy above the pattern high once the next candle confirms', 'Below the pattern low', '1× then 2× the risk; next resistance', 'In sideways chop, with no support nearby, or before confirmation'],
    bearRev: ['Sell / exit below the pattern low once the next candle confirms', 'Above the pattern high', '1× then 2× the risk; next support', 'In a still-strong uptrend with no resistance, or before confirmation'],
    bullCont: ['Buy the break above the pattern high, with the trend', 'Below the pattern low', 'Trend continuation; trail the stop', 'If the pause breaks the first candle\u2019s low \u2014 the pause has become a reversal'],
    bearCont: ['Sell / short the break below the pattern low, with the trend', 'Above the pattern high', 'Trend continuation; trail the stop', 'If the pause breaks the first candle\u2019s high'],
    neutral: ['Wait \u2014 indecision; trade the next candle\u2019s break', 'Beyond the candle\u2019s opposite extreme', 'Set by the confirming candle', 'Never trade the indecision candle alone'],
    warnBear: ['Do not buy fresh; book part profit and tighten stops', 'Above the recent high for any short', 'A pullback toward support', 'In a young trend with strong volume'],
    warnBull: ['Do not short fresh; watch for a reversal candle', 'Below the recent low for any long', 'A bounce toward resistance', 'In a young downtrend with heavy selling']
  };
  const O = {
    1: ['Buy above the hammer\u2019s high once the next candle confirms', 'Just below the hammer\u2019s low (the wick tip)', '1× then 2× the risk; nearest resistance'],
    4: ['Sell / exit below the star\u2019s low after a red confirm', 'Above the shooting star\u2019s high', '1× then 2× the risk; next support'],
    18: ['Bullish: buy above the green engulfing candle. Bearish: sell below the red one', 'Below the pattern low (long) / above the pattern high (short)', '1×\u20132× risk; next swing level'],
    32: ['Buy at/after the close of the 3rd (green) candle', 'Below the low of the star (candle 2)', 'Measured move; 1× then 2× risk'],
    33: ['Buy at/after the third (green) candle\u2019s close', 'Below the doji\u2019s low', 'Measured move; 1×\u20132× risk'],
    34: ['Buy on a small pullback after the third soldier', 'Below the first soldier\u2019s low', 'Trend continuation; trail'],
    40: ['Trade in the direction of the third candle\u2019s gap', 'Beyond the doji\u2019s far extreme', 'Measured move; 1×\u20132× risk'],
    44: ['Sell / short at or after the third (red) candle\u2019s close', 'Above the star\u2019s high', 'Measured move; 1×\u20132× risk'],
    45: ['Short at/after the third (red) candle\u2019s close', 'Above the doji\u2019s high', 'Measured move; 1×\u20132× risk'],
    46: ['Sell on a small bounce after the third crow', 'Above the first crow\u2019s high', 'Trend continuation; trail'],
    53: ['Buy as candle 5 breaks above candle 1\u2019s high', 'Below the low of the 3 small candles', 'Measured move; trail'],
    54: ['Sell as candle 5 breaks below candle 1\u2019s low', 'Above the high of the 3 small candles', 'Measured move; trail'],
    59: ['The window is support: buy pullbacks that hold it', 'A close below the bottom of the window', 'Trend continuation'],
    60: ['The window is resistance: sell bounces that fail at it', 'A close above the top of the window', 'Trend continuation'],
    69: ['Over-extended run: no fresh entries; book part profit, tighten stops', 'For a counter-trade, beyond the latest extreme', 'A pullback to the 20-period average'],
    71: ['Short only on the break below the neckline (valley lows)', 'Above the highest mountain', 'Height of the formation projected down'],
    72: ['Buy only on the break above the neckline (rally highs)', 'Below the lowest river', 'Height of the formation projected up'],
    73: ['Three gaps in a row = exhaustion; prepare to reverse into strength', 'Beyond the last gap\u2019s extreme', 'A fill of the last gap'],
    76: ['Trade the close outside the master candle\u2019s range', 'The opposite end (or midpoint) of the master range', 'Range height projected from the break'],
    77: ['Buy a break above the mother bar\u2019s high / sell a break below its low', 'The opposite side of the mother bar', '1×\u20132× the mother bar\u2019s range'],
    78: ['Follow the close: strong close = continuation next session', 'Beyond the outside bar\u2019s opposite extreme', 'Next level'],
    79: ['Trade back through the inside bar after the false break', 'Beyond the false-break extreme', 'The far side of the range, then 2× risk'],
    80: ['Ride the trend while candles keep one colour with no opposing wicks', 'A colour flip with an opposing wick', 'Trail'],
    82: ['Expect price to revisit the gap; trade a reaction inside the zone, with the trend', 'Beyond the far edge of the gap', 'The swing that created the gap'],
    83: ['Buy (sell) a return into the order block with a reversal candle', 'Beyond the block\u2019s far edge', 'The swing that broke structure'],
    84: ['Buy (sell) back inside the old 20-bar extreme after the false break', 'Beyond the new extreme', 'The middle, then the far side of the range'],
    39: ['Buy on a green confirmation after candle 3', 'Below the lowest low of the trio', '1×\u20132× risk; the prior swing high'],
    42: ['Buy on a green confirmation after the fourth candle', 'Below the capitulation low', '1×\u20132× risk; the prior swing high'],
    57: ['Trade as the trend resumes past the first candle', 'Beyond the pullback candle\u2019s extreme', 'Trend continuation; trail'],
    66: ['Buy the fry-pan gap-up / sell the dumpling gap-down', 'Below the bowl (bull) / above the dome (bear)', 'A large, slow measured move; trail'],
    74: ['Trade with the three parallel candles (buy soldiers, sell crows)', 'Beyond the first line\u2019s extreme', 'Trend continuation; trail'],
    75: ['Enter on the breakout that resumes the trend (candle 5)', 'Beyond the three resting candles', 'Measured move; trail'],
    81: ['Buy when a green brick prints / sell when a red brick prints', 'One brick beyond entry', 'Ride the bricks; exit on the first opposite brick']
  };
  P.plan = (n, kind, bias) => {
    const key = kind === 'warning' ? (bias === 'bear' ? 'warnBear' : 'warnBull')
      : kind === 'indecision' ? 'neutral'
      : (bias === 'bear' ? 'bear' : 'bull') + (kind === 'continuation' ? 'Cont' : 'Rev');
    const t = T[key], o = O[n] || [];
    return { entry: o[0] || t[0], stop: o[1] || t[1], target: o[2] || t[2], skip: t[3] };
  };

  P.detect = (bars, lookback = 5) => {
    const n = bars.length, out = [];
    if (n < 12) return out;
    const o = bars.map(x => x.o), h = bars.map(x => x.h), l = bars.map(x => x.l), c = bars.map(x => x.c), v = bars.map(x => x.v);
    const B = i => Math.abs(c[i] - o[i]), R = i => h[i] - l[i];
    const U = i => h[i] - Math.max(o[i], c[i]), D = i => Math.min(o[i], c[i]) - l[i];
    const up = i => c[i] > o[i], dn = i => c[i] < o[i];
    const top = i => Math.max(o[i], c[i]), bot = i => Math.min(o[i], c[i]), mid = i => (o[i] + c[i]) / 2;
    const avg = (f, i, k = 10) => { let s = 0, m = 0; for (let j = Math.max(0, i - k); j < i; j++) { s += f(j); m++; } return m ? s / m : f(i); };
    const aB = i => avg(B, i) || 1e-9, aR = i => avg(R, i) || 1e-9;
    const doji = i => R(i) > 0 && B(i) <= 0.1 * R(i);
    const longB = i => B(i) >= 1.2 * aB(i) && B(i) >= 0.55 * R(i);
    const smallB = i => B(i) <= 0.6 * aB(i);
    const maru = i => B(i) >= 0.9 * R(i) && longB(i);
    const eq = (a, b, tol) => Math.abs(a - b) <= tol * (a + b) / 2;
    const e10 = [];
    { let p = null; const k = 2 / 11; c.forEach((x, i) => { p = i < 10 ? (i === 9 ? c.slice(0, 10).reduce((a, b) => a + b, 0) / 10 : null) : p + k * (x - p); e10.push(p); }); }
    const tr = i => { // trend going into bar i
      if (i < 7 || e10[i - 1] === null) return 'side';
      if (c[i - 1] < e10[i - 1] && c[i - 1] < c[i - 6] * 0.99) return 'down';
      if (c[i - 1] > e10[i - 1] && c[i - 1] > c[i - 6] * 1.01) return 'up';
      return 'side';
    };
    const vAvg = i => avg(j => v[j], i, 20);
    const add = (num, e, len, bias, kind, extra = {}) => {
      const m = P.META[num]; if (!m) return;
      out.push({ n: num, name: extra.name || m[0], stars: m[1], group: m[2], bias, kind, end: e, start: e - len + 1, t: bars[e].t, ago: n - 1 - e, vol: v[e] > vAvg(e), ...extra });
    };

    const from = Math.max(6, n - lookback);
    for (let i = from; i < n; i++) {
      const t = tr(i), t2 = tr(i - 1), t3 = tr(i - 2), t5 = tr(i - 4);
      const hits0 = out.length;
      // ---------- single candles
      const hamShape = D(i) >= 2 * B(i) && U(i) <= Math.max(0.1 * R(i), 0.5 * B(i)) && bot(i) >= l[i] + 0.6 * R(i) && !doji(i);
      const invShape = U(i) >= 2 * B(i) && D(i) <= Math.max(0.1 * R(i), 0.5 * B(i)) && top(i) <= l[i] + 0.4 * R(i) && !doji(i);
      if (hamShape && t === 'down') add(1, i, 1, 'bull', 'reversal');
      if (hamShape && t === 'up') add(5, i, 1, 'bear', 'reversal');
      if (invShape && t === 'down') add(2, i, 1, 'bull', 'reversal');
      if (invShape && t === 'up') add(4, i, 1, 'bear', 'reversal');
      if (doji(i)) {
        if (D(i) >= 0.6 * R(i) && U(i) <= 0.1 * R(i)) add(3, i, 1, t === 'down' ? 'bull' : 'neutral', t === 'down' ? 'reversal' : 'indecision');
        else if (U(i) >= 0.6 * R(i) && D(i) <= 0.1 * R(i)) add(6, i, 1, t === 'up' ? 'bear' : 'neutral', t === 'up' ? 'reversal' : 'indecision');
        else if (U(i) >= 0.3 * R(i) && D(i) >= 0.3 * R(i) && R(i) >= 1.3 * aR(i)) {
          if (Math.abs(mid(i) - (h[i] + l[i]) / 2) <= 0.1 * R(i)) add(11, i, 1, 'neutral', 'indecision'); else add(8, i, 1, 'neutral', 'indecision');
        } else add(7, i, 1, 'neutral', 'indecision');
      } else if (B(i) <= 0.3 * R(i) && U(i) > B(i) && D(i) > B(i)) {
        if (R(i) >= 1.3 * aR(i) && U(i) >= 2 * B(i) && D(i) >= 2 * B(i)) add(10, i, 1, 'neutral', 'indecision');
        else add(9, i, 1, 'neutral', 'indecision');
      }
      if (maru(i)) add(14, i, 1, up(i) ? 'bull' : 'bear', 'continuation');
      else if (longB(i) && B(i) >= 1.5 * aB(i) && B(i) >= 0.7 * R(i)) add(15, i, 1, up(i) ? 'bull' : 'bear', 'continuation');
      if (longB(i) && up(i) && t === 'down' && o[i] - l[i] <= 0.03 * R(i)) add(16, i, 1, 'bull', 'reversal');
      if (longB(i) && dn(i) && t === 'up' && h[i] - o[i] <= 0.03 * R(i)) add(16, i, 1, 'bear', 'reversal');
      if (D(i) >= 0.66 * R(i) && bot(i) >= l[i] + 0.6 * R(i) && l[i] < l[i - 1]) add(17, i, 1, 'bull', 'reversal');
      if (U(i) >= 0.66 * R(i) && top(i) <= l[i] + 0.4 * R(i) && h[i] > h[i - 1]) add(17, i, 1, 'bear', 'reversal');
      if (out.length === hits0) {
        if (D(i) >= 0.66 * R(i) && R(i) >= aR(i)) add(12, i, 1, 'bull', 'indecision', { name: 'Long lower shadow' });
        else if (U(i) >= 0.66 * R(i) && R(i) >= aR(i)) add(12, i, 1, 'bear', 'indecision', { name: 'Long upper shadow' });
        else if (R(i) <= 0.5 * aR(i)) add(13, i, 1, 'neutral', 'indecision');
      }
      // ---------- two candles (j = previous)
      const j = i - 1;
      if (dn(j) && up(i) && o[i] <= c[j] && c[i] >= o[j] && B(i) > B(j) && t2 === 'down') add(18, i, 2, 'bull', 'reversal', { name: 'Bullish engulfing' });
      if (up(j) && dn(i) && o[i] >= c[j] && c[i] <= o[j] && B(i) > B(j) && t2 === 'up') add(18, i, 2, 'bear', 'reversal', { name: 'Bearish engulfing' });
      if (t2 === 'down' && dn(j) && longB(j) && up(i) && o[i] < c[j] && c[i] > mid(j) && c[i] < o[j]) add(19, i, 2, 'bull', 'reversal');
      if (t2 === 'up' && up(j) && longB(j) && dn(i) && o[i] > c[j] && c[i] < mid(j) && c[i] > o[j]) add(29, i, 2, 'bear', 'reversal');
      if (longB(j) && B(i) <= 0.5 * B(j) && top(i) <= top(j) && bot(i) >= bot(j)) {
        const bias = t2 === 'down' && dn(j) ? 'bull' : t2 === 'up' && up(j) ? 'bear' : null;
        if (bias) add(doji(i) ? 21 : 20, i, 2, bias, 'reversal', { name: (bias === 'bull' ? 'Bullish ' : 'Bearish ') + (doji(i) ? 'harami cross' : 'harami') });
      }
      if (t2 === 'down' && dn(j) && dn(i) && eq(c[i], c[j], 0.002)) add(22, i, 2, 'bull', 'reversal');
      if (t2 === 'up' && up(j) && up(i) && eq(c[i], c[j], 0.002)) add(30, i, 2, 'bear', 'reversal');
      if (t2 === 'down' && dn(j) && dn(i) && longB(j) && top(i) < top(j) && bot(i) > bot(j)) add(23, i, 2, 'bull', 'reversal');
      if (t2 === 'up' && up(j) && up(i) && longB(j) && top(i) < top(j) && bot(i) > bot(j)) add(31, i, 2, 'bear', 'reversal');
      if (t2 === 'down' && dn(j) && up(i) && eq(l[i], l[j], 0.0015)) add(24, i, 2, 'bull', 'reversal', { name: 'Tweezer bottom' });
      if (t2 === 'up' && up(j) && dn(i) && eq(h[i], h[j], 0.0015)) add(24, i, 2, 'bear', 'reversal', { name: 'Tweezer top' });
      if (maru(j) && maru(i) && dn(j) && up(i) && l[i] > h[j]) add(26, i, 2, 'bull', 'reversal', { name: 'Bullish kicking' });
      else if (maru(j) && maru(i) && up(j) && dn(i) && h[i] < l[j]) add(26, i, 2, 'bear', 'reversal', { name: 'Bearish kicking' });
      else if (dn(j) && B(j) >= aB(j) && up(i) && o[i] >= o[j] && longB(i)) add(25, i, 2, 'bull', 'reversal', { name: 'Bullish kicker' });
      else if (up(j) && B(j) >= aB(j) && dn(i) && o[i] <= o[j] && longB(i)) add(25, i, 2, 'bear', 'reversal', { name: 'Bearish kicker' });
      if (t2 === 'down' && dn(j) && longB(j) && up(i) && longB(i) && eq(c[i], c[j], 0.002)) add(27, i, 2, 'bull', 'reversal', { name: 'Bullish counterattack' });
      if (t2 === 'up' && up(j) && longB(j) && dn(i) && longB(i) && eq(c[i], c[j], 0.002)) add(27, i, 2, 'bear', 'reversal', { name: 'Bearish counterattack' });
      if (t2 === 'down' && dn(j) && B(j) >= 0.8 * aB(j) && up(i) && o[i] >= mid(j) && c[i] > mid(j) && !(o[i] <= c[j])) add(28, i, 2, 'bull', 'reversal', { name: 'Above the stomach' });
      if (t2 === 'up' && up(j) && B(j) >= 0.8 * aB(j) && dn(i) && o[i] <= mid(j) && c[i] < mid(j) && !(o[i] >= c[j])) add(28, i, 2, 'bear', 'reversal', { name: 'Below the stomach' });
      if (l[i] > h[j]) add(59, i, 2, 'bull', 'continuation', { zone: [h[j], l[i]] });
      if (h[i] < l[j]) add(60, i, 2, 'bear', 'continuation', { zone: [h[i], l[j]] });
      if (t2 === 'up' && dn(j) && up(i) && eq(o[i], o[j], 0.002) && longB(i)) add(62, i, 2, 'bull', 'continuation', { name: 'Bullish separating lines' });
      if (t2 === 'down' && up(j) && dn(i) && eq(o[i], o[j], 0.002) && longB(i)) add(62, i, 2, 'bear', 'continuation', { name: 'Bearish separating lines' });
      if (t2 === 'down' && dn(j) && longB(j) && up(i) && o[i] < l[j]) {
        if (eq(c[i], l[j], 0.002)) add(63, i, 2, 'bear', 'continuation', { name: 'On-neck line' });
        else if (c[i] > c[j] && c[i] <= c[j] + 0.15 * B(j)) add(63, i, 2, 'bear', 'continuation', { name: 'In-neck line' });
        else if (c[i] > c[j] && c[i] < mid(j)) add(63, i, 2, 'bear', 'continuation', { name: 'Thrusting line' });
      }
      if (longB(j) && smallB(i) && (up(j) ? bot(i) > c[j] : top(i) < c[j])) add(70, i, 2, 'neutral', 'indecision');
      if (h[i] < h[j] && l[i] > l[j]) add(77, i, 2, 'neutral', 'indecision', { zone: [l[j], h[j]] });
      if (h[i] > h[j] && l[i] < l[j]) {
        const pos = R(i) ? (c[i] - l[i]) / R(i) : 0.5;
        add(78, i, 2, pos >= 0.67 ? 'bull' : pos <= 0.33 ? 'bear' : 'neutral', pos >= 0.67 || pos <= 0.33 ? 'continuation' : 'indecision', { zone: [l[i], h[i]] });
      }
      if (i >= 1) {
        const j = i - 1;
        if (t2 === 'up' && up(j) && longB(j) && dn(i) && B(i) <= 0.6 * B(j) && o[i] >= c[j] && o[i] <= h[j] && c[i] > mid(j)) add(57, i, 2, 'bull', 'continuation', { name: 'Upside tasuki line' });
        if (t2 === 'down' && dn(j) && longB(j) && up(i) && B(i) <= 0.6 * B(j) && o[i] <= c[j] && o[i] >= l[j] && c[i] < mid(j)) add(57, i, 2, 'bear', 'continuation', { name: 'Downside tasuki line' });
      }
      // ---------- three candles (s = first)
      const s = i - 2;
      if (s >= 1) {
        const midS = s + 1;
        if (t3 === 'down' && dn(s) && longB(s) && smallB(midS) && top(midS) < c[s] && up(i) && c[i] > mid(s)) {
          if (h[midS] < l[s] && l[i] > h[midS] && doji(midS)) add(40, i, 3, 'bull', 'reversal', { name: 'Bullish abandoned baby' });
          else add(doji(midS) ? 33 : 32, i, 3, 'bull', 'reversal');
        }
        if (t3 === 'up' && up(s) && longB(s) && smallB(midS) && bot(midS) > c[s] && dn(i) && c[i] < mid(s)) {
          if (l[midS] > h[s] && h[i] < l[midS] && doji(midS)) add(40, i, 3, 'bear', 'reversal', { name: 'Bearish abandoned baby' });
          else add(doji(midS) ? 45 : 44, i, 3, 'bear', 'reversal');
        }
        const soldier = k => up(k) && B(k) >= 0.6 * R(k) && B(k) >= 0.8 * aB(k) && U(k) <= 0.25 * R(k);
        const crow = k => dn(k) && B(k) >= 0.6 * R(k) && B(k) >= 0.8 * aB(k) && D(k) <= 0.25 * R(k);
        if (t3 !== 'up' && soldier(s) && soldier(midS) && soldier(i) && c[midS] > c[s] && c[i] > c[midS] && o[midS] >= o[s] && o[midS] <= c[s] && o[i] >= o[midS] && o[i] <= c[midS]) add(34, i, 3, 'bull', 'reversal');
        if (t3 !== 'down' && crow(s) && crow(midS) && crow(i) && c[midS] < c[s] && c[i] < c[midS] && o[midS] <= o[s] && o[midS] >= c[s] && o[i] <= o[midS] && o[i] >= c[midS]) {
          if (eq(o[midS], c[s], 0.003) && eq(o[i], c[midS], 0.003)) add(47, i, 3, 'bear', 'reversal'); else add(46, i, 3, 'bear', 'reversal');
        }
        // three stars in the south: shrinking reds, each low higher, the last a small marubozu inside candle 2
        if (t3 === 'down' && dn(s) && longB(s) && D(s) >= 0.3 * R(s) && dn(midS) && B(midS) < B(s) && o[midS] < o[s] && o[midS] > c[s] && l[midS] > l[s]
          && dn(i) && B(i) < B(midS) && h[i] <= h[midS] && l[i] >= l[midS] && U(i) <= 0.15 * R(i) && D(i) <= 0.15 * R(i)) add(39, i, 3, 'bull', 'reversal');
        // san-pei: three same-colour candles in a row, each closing beyond the last
        const line = (k, bull) => (bull ? up(k) : dn(k)) && B(k) >= 0.55 * R(k) && B(k) >= 1.1 * aB(k);
        const opensIn = k => o[k] >= Math.min(o[k - 1], c[k - 1]) * 0.997 && o[k] <= Math.max(o[k - 1], c[k - 1]) * 1.003;
        if (line(s, true) && line(midS, true) && line(i, true) && opensIn(midS) && opensIn(i) && c[midS] > c[s] && c[i] > c[midS]) add(74, i, 3, 'bull', t3 === 'up' ? 'continuation' : 'reversal', { name: 'San-pei: three white soldiers' });
        if (line(s, false) && line(midS, false) && line(i, false) && opensIn(midS) && opensIn(i) && c[midS] < c[s] && c[i] < c[midS]) add(74, i, 3, 'bear', t3 === 'down' ? 'continuation' : 'reversal', { name: 'San-pei: three black crows' });
        // three inside / outside: harami or engulfing on (s, s+1) confirmed by candle 3
        if (t3 === 'down' && dn(s) && longB(s) && up(midS) && top(midS) <= o[s] && bot(midS) >= c[s] && up(i) && c[i] > o[s]) add(35, i, 3, 'bull', 'reversal', { name: 'Three inside up' });
        if (t3 === 'up' && up(s) && longB(s) && dn(midS) && top(midS) <= c[s] && bot(midS) >= o[s] && dn(i) && c[i] < o[s]) add(35, i, 3, 'bear', 'reversal', { name: 'Three inside down' });
        if (t3 === 'down' && dn(s) && up(midS) && o[midS] <= c[s] && c[midS] >= o[s] && up(i) && c[i] > c[midS]) add(36, i, 3, 'bull', 'reversal', { name: 'Three outside up' });
        if (t3 === 'up' && up(s) && dn(midS) && o[midS] >= c[s] && c[midS] <= o[s] && dn(i) && c[i] < c[midS]) add(36, i, 3, 'bear', 'reversal', { name: 'Three outside down' });
        if (t3 === 'down' && dn(s) && up(midS) && dn(i) && eq(c[i], c[s], 0.002)) add(37, i, 3, 'bull', 'reversal');
        if (t3 === 'down' && dn(s) && longB(s) && dn(midS) && D(midS) >= 2 * B(midS) && l[midS] < l[s] && up(i) && smallB(i) && top(i) < c[midS]) add(38, i, 3, 'bull', 'reversal');
        if (t3 === 'up' && up(s) && longB(s) && dn(midS) && bot(midS) > c[s] && dn(i) && o[i] <= o[midS] && o[i] >= c[midS] && c[i] < c[s] && c[i] > o[s]) add(48, i, 3, 'bear', 'reversal');
        if (t3 === 'up' && up(s) && longB(s) && dn(midS) && smallB(midS) && bot(midS) > c[s] && dn(i) && o[i] > o[midS] && c[i] < c[midS] && c[i] > c[s]) add(49, i, 3, 'bear', 'reversal');
        if (t3 === 'up' && up(s) && up(midS) && up(i) && c[midS] > c[s] && c[i] > c[midS] && B(s) > B(midS) && B(midS) > B(i) && U(i) > U(s) && U(i) >= 0.5 * B(i)) add(50, i, 3, 'bear', 'warning');
        if (t3 === 'up' && up(s) && longB(s) && up(midS) && longB(midS) && c[midS] > c[s] && smallB(i) && o[i] >= c[midS] * 0.998) add(51, i, 3, 'bear', 'warning');
        if (t3 === 'up' && up(s) && up(midS) && bot(midS) > top(s) && dn(i) && o[i] < c[midS] && o[i] > o[midS]) {
          if (c[i] < bot(midS) && c[i] > top(s)) add(55, i, 3, 'bull', 'continuation');
          else if (c[i] < o[midS] && c[i] > o[s] && c[i] <= top(s)) add(64, i, 3, 'bull', 'continuation', { name: 'Upside gap three methods' });
        }
        if (t3 === 'down' && dn(s) && dn(midS) && top(midS) < bot(s) && up(i) && o[i] > c[midS] && o[i] < o[midS]) {
          if (c[i] > top(midS) && c[i] < bot(s)) add(56, i, 3, 'bear', 'continuation');
          else if (c[i] > o[midS] && c[i] < o[s] && c[i] >= bot(s)) add(64, i, 3, 'bear', 'continuation', { name: 'Downside gap three methods' });
        }
        if (t3 === 'up' && l[midS] > h[s] && up(midS) && up(i) && eq(o[i], o[midS], 0.005) && Math.abs(B(i) - B(midS)) <= 0.35 * B(midS)) add(61, i, 3, 'bull', 'continuation');
        // fair value gap (three-candle imbalance)
        if (l[i] > h[s]) add(82, i, 3, 'bull', 'continuation', { name: 'Bullish fair value gap', zone: [h[s], l[i]] });
        if (h[i] < l[s]) add(82, i, 3, 'bear', 'continuation', { name: 'Bearish fair value gap', zone: [h[i], l[s]] });
      }
      // ---------- four & five candles
      const f = i - 3;
      if (f >= 1 && t5 !== 'side') {
        if (up(f) && up(f + 1) && up(f + 2) && c[f + 1] > c[f] && c[f + 2] > c[f + 1] && dn(i) && o[i] >= c[f + 2] && c[i] <= o[f]) add(43, i, 4, 'bull', 'continuation', { name: 'Bullish three line strike' });
        if (dn(f) && dn(f + 1) && dn(f + 2) && c[f + 1] < c[f] && c[f + 2] < c[f + 1] && up(i) && o[i] <= c[f + 2] && c[i] >= o[f]) add(43, i, 4, 'bear', 'continuation', { name: 'Bearish three line strike' });
      }
      if (f >= 1) {
        const mz = k => dn(k) && B(k) >= 0.85 * R(k);
        if (tr(f) === 'down' && mz(f) && mz(f + 1) && dn(f + 2) && o[f + 2] < c[f + 1] && h[f + 2] > c[f + 1] && dn(i) && o[i] > h[f + 2] && c[i] < l[f + 2]) add(42, i, 4, 'bull', 'reversal');
      }
      const g = i - 4;
      if (g >= 1) {
        const rest = k => B(k) <= 0.6 * B(g) && h[k] <= h[g] + 0.25 * R(g) && l[k] >= l[g] - 0.25 * R(g);
        if (up(g) && longB(g) && [g + 1, g + 2, g + 3].every(rest) && up(i) && c[i] > Math.max(h[g], h[g + 1], h[g + 2], h[g + 3])) add(75, i, 5, 'bull', 'continuation', { name: 'San-po: rising three methods' });
        if (dn(g) && longB(g) && [g + 1, g + 2, g + 3].every(rest) && dn(i) && c[i] < Math.min(l[g], l[g + 1], l[g + 2], l[g + 3])) add(75, i, 5, 'bear', 'continuation', { name: 'San-po: falling three methods' });
        const tg = tr(g), inside = k => h[k] <= h[g] * 1.002 && l[k] >= l[g] * 0.998 && B(k) <= 0.6 * B(g);
        const reds = [g + 1, g + 2, g + 3].filter(dn).length, greens = 3 - reds;
        if (up(g) && longB(g) && [g + 1, g + 2, g + 3].every(inside) && reds >= 2 && up(i) && c[i] > c[g]) add(53, i, 5, 'bull', 'continuation');
        if (dn(g) && longB(g) && [g + 1, g + 2, g + 3].every(inside) && greens >= 2 && dn(i) && c[i] < c[g]) add(54, i, 5, 'bear', 'continuation');
        if (up(g) && longB(g) && bot(g + 1) > c[g] && smallB(g + 1) && Math.min(l[g + 1], l[g + 2], l[g + 3]) > mid(g) && up(i) && c[i] > Math.max(h[g], h[g + 1], h[g + 2], h[g + 3])) add(58, i, 5, 'bull', 'continuation');
        if (tg === 'down' && dn(g) && dn(g + 1) && dn(g + 2) && o[g + 1] < o[g] && c[g + 1] < c[g] && o[g + 2] < o[g + 1] && c[g + 2] < c[g + 1] && dn(g + 3) && U(g + 3) >= B(g + 3) && up(i) && o[i] > o[g + 3]) add(41, i, 5, 'bull', 'reversal');
        if (tg === 'up' && up(g) && up(g + 1) && up(g + 2) && o[g + 1] > o[g] && c[g + 1] > c[g] && o[g + 2] > o[g + 1] && c[g + 2] > c[g + 1] && up(g + 3) && D(g + 3) >= B(g + 3) && dn(i) && o[i] < o[g + 3]) add(52, i, 5, 'bear', 'reversal');
        if (tg === 'down' && dn(g) && longB(g) && dn(g + 1) && top(g + 1) < bot(g) && c[g + 2] < c[g + 1] && c[g + 3] < c[g + 2] && up(i) && longB(i) && c[i] > top(g + 1) && c[i] < bot(g)) add(68, i, 5, 'bull', 'reversal', { name: 'Bullish breakaway' });
        if (tg === 'up' && up(g) && longB(g) && up(g + 1) && bot(g + 1) > top(g) && c[g + 2] > c[g + 1] && c[g + 3] > c[g + 2] && dn(i) && longB(i) && c[i] < bot(g + 1) && c[i] > top(g)) add(68, i, 5, 'bear', 'reversal', { name: 'Bearish breakaway' });
        // price gapping plays: four small candles in a tight band, then a gap away from it
        const band = [g, g + 1, g + 2, g + 3];
        const bh = Math.max(...band.map(k => h[k])), bl = Math.min(...band.map(k => l[k]));
        if (band.every(k => B(k) <= 0.7 * aB(k)) && (bh - bl) <= 0.04 * c[g]) {
          if (tg === 'up' && l[i] > bh) add(65, i, 5, 'bull', 'continuation', { name: 'High-price gapping play' });
          if (tg === 'down' && h[i] < bl) add(65, i, 5, 'bear', 'continuation', { name: 'Low-price gapping play' });
        }
      }
      // tower top / bottom: long candle, 2-4 small candles, long opposite candle
      for (let k = 3; k <= 5; k++) {
        const a = i - k; if (a < 2) continue;
        const ta = tr(a), mids = []; for (let q = a + 1; q < i; q++) mids.push(q);
        if (!mids.every(q => B(q) <= 0.6 * aB(q))) continue;
        if (ta === 'down' && dn(a) && longB(a) && up(i) && longB(i) && c[i] > Math.max(...mids.map(q => h[q]))) { add(67, i, k + 1, 'bull', 'reversal', { name: 'Tower bottom' }); break; }
        if (ta === 'up' && up(a) && longB(a) && dn(i) && longB(i) && c[i] < Math.min(...mids.map(q => l[q]))) { add(67, i, k + 1, 'bear', 'reversal', { name: 'Tower top' }); break; }
      }
      // master candle: a bar whose range holds the next four bars
      const m = i - 4;
      if (m >= 1 && [1, 2, 3].every(k => h[m + k] <= h[m] && l[m + k] >= l[m]) && (h[i] > h[m] || l[i] < l[m] || (h[i] <= h[m] && l[i] >= l[m]))) {
        const brk = c[i] > h[m] ? 'bull' : c[i] < l[m] ? 'bear' : 'neutral';
        add(76, i, 5, brk, brk === 'neutral' ? 'indecision' : 'continuation', { zone: [l[m], h[m]], name: brk === 'neutral' ? 'Master candle (coiling)' : 'Master candle breakout' });
      }
      // hikkake: inside bar, false break, then close back through the far side
      for (let k = i - 3; k <= i - 1; k++) {
        if (k < 2 || !(h[k] < h[k - 1] && l[k] > l[k - 1])) continue;
        const fb = k + 1; if (fb >= i) continue;
        if (l[fb] < l[k] && h[fb] <= h[k] && c[i] > h[k]) { add(79, i, i - k + 2, 'bull', 'reversal', { name: 'Bullish hikkake' }); break; }
        if (h[fb] > h[k] && l[fb] >= l[k] && c[i] < l[k]) { add(79, i, i - k + 2, 'bear', 'reversal', { name: 'Bearish hikkake' }); break; }
      }
      // turtle soup: false break of the 20-bar extreme
      if (i >= 21) {
        let lo = Infinity, loI = -1, hi = -Infinity, hiI = -1;
        for (let q = i - 20; q < i; q++) { if (l[q] < lo) { lo = l[q]; loI = q; } if (h[q] > hi) { hi = h[q]; hiI = q; } }
        if (loI <= i - 4 && l[i] < lo && c[i] > lo) add(84, i, 1, 'bull', 'reversal', { name: 'Turtle soup (bullish)', zone: [l[i], lo] });
        if (hiI <= i - 4 && h[i] > hi && c[i] < hi) add(84, i, 1, 'bear', 'reversal', { name: 'Turtle soup (bearish)', zone: [hi, h[i]] });
      }
    }

    // ---------- whole-window structures, judged at the last bar
    const L = n - 1;
    // eight-ten-twelve new price lines
    let hh = 0, ll = 0;
    for (let q = L; q > 0 && h[q] > h[q - 1]; q--) hh++;
    for (let q = L; q > 0 && l[q] < l[q - 1]; q--) ll++;
    if (hh >= 8) add(69, L, hh, 'bear', 'warning', { name: hh + ' new highs in a row' });
    if (ll >= 8) add(69, L, ll, 'bull', 'warning', { name: ll + ' new lows in a row' });
    // san-ku: three windows in the same direction within 10 bars
    let gu = 0, gd = 0;
    for (let q = Math.max(1, L - 9); q <= L; q++) { if (l[q] > h[q - 1]) gu++; if (h[q] < l[q - 1]) gd++; }
    if (gu >= 3) add(73, L, 10, 'bear', 'warning', { name: 'Three rising gaps (exhaustion)' });
    if (gd >= 3) add(73, L, 10, 'bull', 'warning', { name: 'Three falling gaps (capitulation)' });
    // san-zan / san-sen: three swing extremes within 3% over the last 60 bars
    const sw = (k, isHigh) => { for (let q = k - 2; q <= k + 2; q++) if (q !== k && (isHigh ? h[q] >= h[k] : l[q] <= l[k])) return false; return true; };
    const peaks = [], troughs = [];
    for (let k = Math.max(2, L - 60); k <= L - 2; k++) { if (sw(k, true)) peaks.push(k); if (sw(k, false)) troughs.push(k); }
    const triple = (pts, val, isTop) => {
      for (let a = pts.length - 3; a >= 0; a--) {
        const tri = pts.slice(a, a + 3), vals = tri.map(val), m3 = vals.reduce((x, y) => x + y, 0) / 3;
        if (vals.every(x => Math.abs(x - m3) <= 0.03 * m3) && tri[2] - tri[0] >= 8) {
          let neck = isTop ? Infinity : -Infinity;
          for (let q = tri[0]; q <= tri[2]; q++) neck = isTop ? Math.min(neck, l[q]) : Math.max(neck, h[q]);
          const done = isTop ? c[L] < neck : c[L] > neck;
          const extreme = isTop ? Math.max(...vals) : Math.min(...vals);
          const still = isTop ? Math.max(...h.slice(tri[2])) <= extreme * 1.01 : Math.min(...l.slice(tri[2])) >= extreme * 0.99;
          if (still) return { tri, neck, done, extreme };
        }
      }
      return null;
    };
    const tt = triple(peaks, k => h[k], true), tb = triple(troughs, k => l[k], false);
    if (tt) add(71, L, L - tt.tri[0] + 1, 'bear', 'reversal', { name: tt.done ? 'San-zan triple top (neckline broken)' : 'San-zan triple top (forming)', zone: [tt.neck, tt.extreme], conf: tt.done ? 'confirmed' : 'pending' });
    if (tb) add(72, L, L - tb.tri[0] + 1, 'bull', 'reversal', { name: tb.done ? 'San-sen triple bottom (neckline broken)' : 'San-sen triple bottom (forming)', zone: [tb.extreme, tb.neck], conf: tb.done ? 'confirmed' : 'pending' });
    // dumpling top / fry-pan bottom: a rounded bowl or dome of 10-30 bars, then a gap away from it in the last 3 bars
    for (let gi = L; gi >= Math.max(11, L - 2); gi--) {
      const gapUp = l[gi] > h[gi - 1], gapDn = h[gi] < l[gi - 1];
      if (!gapUp && !gapDn) continue;
      let found = false;
      for (const N of [30, 24, 18, 12]) {
        const a = gi - N; if (a < 0) continue;
        const ys = c.slice(a, gi), xs = ys.map((_, q) => q), m = ys.length;
        const mx = xs.reduce((p, q) => p + q, 0) / m, my = ys.reduce((p, q) => p + q, 0) / m;
        // quadratic fit y = A x^2 + Bx + C by least squares on centred x
        const X = xs.map(q => q - mx), S2 = X.reduce((p, q) => p + q * q, 0), S4 = X.reduce((p, q) => p + q ** 4, 0);
        const Sy = ys.reduce((p, q, k) => p + X[k] * (q - my), 0), S2y = ys.reduce((p, q, k) => p + X[k] * X[k] * (q - my), 0);
        const A = S2y / (S4 - S2 * S2 / m), Bq = Sy / S2, C = my - A * S2 / m;
        const fit = X.map(q => A * q * q + Bq * q + C), sst = ys.reduce((p, q) => p + (q - my) ** 2, 0), sse = ys.reduce((p, q, k) => p + (q - fit[k]) ** 2, 0);
        const r2 = sst ? 1 - sse / sst : 0, vx = -Bq / (2 * A || 1e-9) + mx;
        const depth = (Math.max(...ys) - Math.min(...ys)) / my;
        if (r2 < 0.6 || depth < 0.05 || vx < m * 0.25 || vx > m * 0.75) continue;
        if (gapUp && A > 0) { add(66, gi, N + 1, 'bull', 'reversal', { name: 'Fry-pan bottom (rounded base + gap up)', zone: [Math.min(...l.slice(a, gi)), h[gi - 1]] }); found = true; break; }
        if (gapDn && A < 0) { add(66, gi, N + 1, 'bear', 'reversal', { name: 'Dumpling top (rounded top + gap down)', zone: [l[gi - 1], Math.max(...h.slice(a, gi))] }); found = true; break; }
      }
      if (found) break;
    }
    // renko bricks: box = 14-bar ATR at the last bar, built on closes over the last 60 bars
    {
      const trs = bars.map((x, q) => q ? Math.max(x.h - x.l, Math.abs(x.h - c[q - 1]), Math.abs(x.l - c[q - 1])) : x.h - x.l);
      const box = trs.slice(-14).reduce((p, q) => p + q, 0) / Math.min(14, trs.length);
      if (box > 0) {
        const st = Math.max(0, L - 60), bricks = []; let base = c[st], dir = 0;
        for (let q = st + 1; q <= L; q++) {
          while (true) {
            if (dir >= 0 && c[q] >= base + box) { base += box; dir = 1; bricks.push({ d: 1, q }); }
            else if (dir <= 0 && c[q] <= base - box) { base -= box; dir = -1; bricks.push({ d: -1, q }); }
            else if (dir === 1 && c[q] <= base - 2 * box) { base -= 2 * box; dir = -1; bricks.push({ d: -1, q }); }
            else if (dir === -1 && c[q] >= base + 2 * box) { base += 2 * box; dir = 1; bricks.push({ d: 1, q }); }
            else break;
          }
        }
        const lb = bricks[bricks.length - 1], pb = bricks[bricks.length - 2];
        if (lb && L - lb.q <= Math.max(2, lookback - 1)) {
          const flip = pb && pb.d !== lb.d, run = bricks.slice().reverse().findIndex(b => b.d !== lb.d);
          const k = run < 0 ? bricks.length : run;
          add(81, lb.q, 1, lb.d > 0 ? 'bull' : 'bear', flip ? 'reversal' : 'continuation', { name: flip ? 'Renko: fresh ' + (lb.d > 0 ? 'green' : 'red') + ' brick after the opposite colour' : 'Renko: ' + k + ' ' + (lb.d > 0 ? 'green' : 'red') + ' bricks running', zone: [base - (lb.d > 0 ? box : 0), base + (lb.d < 0 ? box : 0)] });
        }
      }
    }
    // heikin-ashi trend state
    {
      const ha = []; bars.forEach((x, q) => { const cc = (x.o + x.h + x.l + x.c) / 4, oo = q ? (ha[q - 1].o + ha[q - 1].c) / 2 : (x.o + x.c) / 2; ha.push({ o: oo, c: cc, h: Math.max(x.h, oo, cc), l: Math.min(x.l, oo, cc) }); });
      const last3 = ha.slice(-3);
      if (last3.every(x => x.c > x.o && (Math.min(x.o, x.c) - x.l) <= 0.05 * (x.h - x.l))) add(80, L, 3, 'bull', 'continuation', { name: 'Heikin-ashi: strong up candles' });
      else if (last3.every(x => x.c < x.o && (x.h - Math.max(x.o, x.c)) <= 0.05 * (x.h - x.l))) add(80, L, 3, 'bear', 'continuation', { name: 'Heikin-ashi: strong down candles' });
      else {
        const a = ha[L], b = ha[L - 1];
        if ((a.c > a.o) !== (b.c > b.o)) add(80, L, 2, a.c > a.o ? 'bull' : 'bear', 'warning', { name: 'Heikin-ashi colour flip to ' + (a.c > a.o ? 'green' : 'red') });
      }
    }
    // unfilled fair value gaps and order blocks over the last 30 bars (levels, not signals)
    const atr = (() => { const t = bars.map((x, q) => q ? Math.max(x.h - x.l, Math.abs(x.h - c[q - 1]), Math.abs(x.l - c[q - 1])) : x.h - x.l); const o2 = []; let p = null; t.forEach((x, q) => { p = q < 14 ? (q === 13 ? t.slice(0, 14).reduce((a, b) => a + b, 0) / 14 : null) : (p * 13 + x) / 14; o2.push(p); }); return o2; })();
    const zones = [];
    for (let q = Math.max(2, L - 30); q <= L; q++) {
      if (l[q] > h[q - 2] && Math.min(...l.slice(q + 1).concat([Infinity])) > h[q - 2]) zones.push({ kind: 'fvg', bias: 'bull', zone: [h[q - 2], l[q]], t: bars[q].t, i: q });
      if (h[q] < l[q - 2] && Math.max(...h.slice(q + 1).concat([-Infinity])) < l[q - 2]) zones.push({ kind: 'fvg', bias: 'bear', zone: [h[q], l[q - 2]], t: bars[q].t, i: q });
    }
    for (let k = Math.max(11, L - 30); k <= L - 2; k++) {
      if (atr[k] === null) continue;
      const prevHi = Math.max(...h.slice(k - 10, k)), prevLo = Math.min(...l.slice(k - 10, k));
      if (c[k + 2] - o[k] >= 2 * atr[k] && c[k + 2] > prevHi) {
        for (let q = k; q >= k - 2; q--) if (dn(q)) { if (Math.min(...c.slice(q + 1)) > l[q]) zones.push({ kind: 'ob', bias: 'bull', zone: [l[q], h[q]], t: bars[q].t, i: q }); break; }
      }
      if (o[k] - c[k + 2] >= 2 * atr[k] && c[k + 2] < prevLo) {
        for (let q = k; q >= k - 2; q--) if (up(q)) { if (Math.max(...c.slice(q + 1)) < h[q]) zones.push({ kind: 'ob', bias: 'bear', zone: [l[q], h[q]], t: bars[q].t, i: q }); break; }
      }
    }
    const pick = (kind, bias) => zones.filter(z => z.kind === kind && z.bias === bias).sort((a, b) => b.i - a.i)[0];
    [['fvg', 'bull'], ['fvg', 'bear'], ['ob', 'bull'], ['ob', 'bear']].forEach(([k, b]) => {
      const z = pick(k, b); if (!z) return;
      const num = k === 'fvg' ? 82 : 83;
      if (out.some(x => x.n === num && x.end === z.i)) return;
      add(num, z.i, 1, b, 'level', { name: (b === 'bull' ? 'Unfilled bullish ' : 'Unfilled bearish ') + (k === 'fvg' ? 'fair value gap' : 'order block'), zone: z.zone, level: true });
    });

    // confirmation of reversal patterns by later closes
    out.forEach(p => {
      if (p.conf) return;
      if (p.kind !== 'reversal' && p.kind !== 'continuation') { p.conf = null; return; }
      if (p.ago === 0) { p.conf = 'pending'; return; }
      const hiP = Math.max(...h.slice(p.start, p.end + 1)), loP = Math.min(...l.slice(p.start, p.end + 1));
      const after = c.slice(p.end + 1, p.end + 4);
      if (p.bias === 'bull') p.conf = after.some(x => x > hiP) ? 'confirmed' : after.some(x => x < loP) ? 'failed' : 'pending';
      else if (p.bias === 'bear') p.conf = after.some(x => x < loP) ? 'confirmed' : after.some(x => x > hiP) ? 'failed' : 'pending';
      else p.conf = null;
      p.hi = hiP; p.lo = loP;
    });
    out.forEach(p => { if (p.hi === undefined) { p.hi = Math.max(...h.slice(p.start, p.end + 1)); p.lo = Math.min(...l.slice(p.start, p.end + 1)); } p.plan = P.plan(p.n, p.kind, p.bias); });
    // de-duplicate: same pattern number on the same bar
    const seen = new Set();
    return out.filter(p => { const k = p.n + ':' + p.end + ':' + p.bias; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => a.ago - b.ago || b.stars - a.stars);
  };

  if (typeof module !== 'undefined') module.exports = P;
  else root.PAT = P;
})(typeof window !== 'undefined' ? window : globalThis);
