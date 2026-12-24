/* Web version: stands in for the Claude page runtime so the same report code runs on an ordinary website.
   Prices: Alpha Vantage REST API with the tester's own free key.
   Research: either copy-and-paste through the tester's claude.ai account, or the tester's own Anthropic API key.
   Keys are kept in this browser only (localStorage) and sent only to alphavantage.co and api.anthropic.com. */
(function () {
  const K = { av: 'sr.web.avkey', ant: 'sr.web.antkey', mode: 'sr.web.mode' };
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } };
  window.SR_WEB = { paste: () => (get(K.mode) || 'paste') === 'paste' };

  // phone layout for report tables: label each cell with its column heading
  new MutationObserver(() => {
    for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      const h = c.closest('table').rows[0].cells[i]; c.dataset.l = h ? h.textContent : '';
    }
  }).observe(document, { childList: true, subtree: true });
  const fail = (code, webMsg) => ({ code, message: webMsg, webMsg });

  // small cache with an age limit, so repeat runs do not spend the tester's quota
  const cget = (k, ttl) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v && Date.now() - v.at < ttl) return v.d; } catch (e) { } return null; };
  const cset = (k, d) => {
    const v = JSON.stringify({ at: Date.now(), d });
    try { localStorage.setItem(k, v); }
    catch (e) { try { Object.keys(localStorage).filter(x => x.startsWith('sr.c.')).forEach(x => localStorage.removeItem(x)); localStorage.setItem(k, v); } catch (_) { } }
  };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  const wrap = text => { let payload = text; const s = text.trim(); if (s[0] === '{' || s[0] === '[') { try { payload = JSON.parse(s); } catch (e) { } } return { content: [{ type: 'text', text }], payload }; };

  // ------------------------------------------------------------ prices
  const mcp = {
    async callTool(server, tool, input, opts) {
      input = input || {}; opts = opts || {};
      const key = get(K.av).trim();
      if (!key) {
        const s = document.getElementById('setup'), k = document.getElementById('k-av');
        if (s) { s.open = true; s.scrollIntoView({ block: 'start' }); if (k) setTimeout(() => k.focus(), 50); }
        throw fail('needs_key', 'Add your free Alpha Vantage key under Setup, then press Generate again.');
      }
      const q = { function: tool };
      Object.keys(input).forEach(k => { if (k !== 'return_full_data') q[k] = String(input[k]); });
      const ck = 'sr.c.av.' + JSON.stringify(q);
      const ttl = (opts.cache && opts.cache.staleTime) || 0;
      if (ttl && !(opts.cache && opts.cache.refresh)) { const hit = cget(ck, ttl); if (hit) return wrap(hit); }
      let text;
      try {
        const r = await fetch('https://www.alphavantage.co/query?' + new URLSearchParams({ ...q, apikey: key }), { signal: opts.signal, referrerPolicy: 'no-referrer' });
        text = await r.text();
      } catch (e) {
        if (e && e.name === 'AbortError') throw fail('cancelled', 'Stopped.');
        throw fail('upstream_error', 'Could not reach Alpha Vantage. Check your internet connection and try again.');
      }
      if (/^\s*timestamp,/i.test(text) || /"bestMatches"/.test(text)) cset(ck, text);
      return wrap(text);
    }
  };

  // ------------------------------------------------------------ research
  const urls = t => [...new Set((t.match(/https:\/\/[^\s)\]"'<>]+/g) || []).map(u => u.replace(/[.,;]+$/, '')))].slice(0, 20).map(url => { let title = url; try { title = new URL(url).hostname; } catch (e) { } return { url, title }; });

  async function viaApi(prompt, opts, key) {
    const deep = opts.modelTier === 'complex';
    const body = { model: deep ? 'claude-opus-5-6' : 'claude-sonnet-5-6', max_tokens: 16000, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: deep ? 16 : 10 }] };
    let turn = [];
    for (let round = 0; round < 5; round++) {
      const messages = [{ role: 'user', content: prompt }];
      if (turn.length) messages.push({ role: 'assistant', content: turn });
      let r;
      try {
        r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST', signal: opts.signal,
          headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ ...body, messages })
        });
      } catch (e) {
        if (e && e.name === 'AbortError') throw fail('cancelled', 'Research stopped. The report below uses price data only.');
        throw fail('upstream_error', 'Could not reach the Anthropic API. The report uses price data only.');
      }
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const m = (data.error && data.error.message) || ('HTTP ' + r.status);
        if (r.status === 401 || r.status === 403) throw fail('not_granted', 'Anthropic did not accept the API key (' + m + '). Check it under Setup.');
        if (r.status === 429) throw fail('rate_limited', 'Anthropic rate limit reached (' + m + '). Try again in a minute.');
        if (/credit|billing/i.test(m)) throw fail('rate_limited', 'Your Anthropic account needs credit: ' + m);
        throw fail('upstream_error', 'Anthropic API error: ' + m);
      }
      turn = turn.concat(data.content || []);
      if (data.stop_reason !== 'pause_turn') break;
    }
    const text = turn.filter(b => b.type === 'text').map(b => b.text).join('');
    if (!text.trim()) throw fail('empty_completion', 'Claude returned no text. Try Refresh research.');
    const seen = new Map();
    turn.forEach(b => { if (b.type === 'text' && Array.isArray(b.citations)) b.citations.forEach(c => { if (c && c.url && !seen.has(c.url)) seen.set(c.url, c.title || c.url); }); });
    if (!seen.size) turn.forEach(b => { if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) b.content.forEach(x => { if (x && x.url && !seen.has(x.url)) seen.set(x.url, x.title || x.url); }); });
    return { text, truncated: false, sources: [...seen].slice(0, 20).map(([url, title]) => ({ url, title })) };
  }

  function viaPaste(prompt, opts) {
    prompt += '\nAdd one more key, "sourceUrls": [string] (the https pages you used; max 12).';
    return new Promise((resolve, reject) => {
      const $ = id => document.getElementById(id);
      const box = $('mr'), note = $('mr-note');
      $('mr-prompt').value = prompt; $('mr-answer').value = ''; note.textContent = '';
      const back = [...document.body.children].filter(el => el !== box && el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE' && !el.inert);
      back.forEach(el => { el.inert = true; });
      box.hidden = false;
      $('mr-copy').focus();
      const esc = e => { if (e.key === 'Escape') skip(); };
      document.addEventListener('keydown', esc);
      const off = () => {
        $('mr-copy').removeEventListener('click', copy); $('mr-use').removeEventListener('click', use);
        $('mr-skip').removeEventListener('click', skip); if (opts.signal) opts.signal.removeEventListener('abort', skip);
        document.removeEventListener('keydown', esc);
      };
      const end = () => { box.hidden = true; back.forEach(el => { el.inert = false; }); off(); };
      async function copy() {
        try { await navigator.clipboard.writeText(prompt); note.textContent = 'Copied. Paste it into a new Claude chat with web search on.'; }
        catch (e) { $('mr-prompt').focus(); $('mr-prompt').select(); note.textContent = 'Press Ctrl + C (Cmd + C on a Mac) to copy the selected prompt.'; }
      }
      function use() {
        const t = $('mr-answer').value.trim();
        if (!t) { note.textContent = 'Paste Claude\u2019s whole answer into the box first.'; $('mr-answer').focus(); return; }
        end(); resolve({ text: t, truncated: false, sources: urls(t) });
      }
      function skip() { end(); reject(fail('cancelled', 'Research skipped. The report below uses price data only.')); }
      $('mr-copy').addEventListener('click', copy); $('mr-use').addEventListener('click', use); $('mr-skip').addEventListener('click', skip);
      if (opts.signal) opts.signal.addEventListener('abort', skip, { once: true });
    });
  }

  async function sample(prompt, opts) {
    opts = opts || {};
    const mode = get(K.mode) || 'paste', key = get(K.ant).trim();
    const ck = 'sr.c.res.' + hash(prompt + '|' + (opts.modelTier || '') + '|' + mode);
    const ttl = opts.cache && opts.cache.gcTime;
    if (ttl && !opts.cache.refresh) { const hit = cget(ck, ttl); if (hit) { if (opts.onText) opts.onText({ text: hit.text, delta: hit.text }); return hit; } }
    if (mode === 'api' && !key) throw fail('not_granted', 'Choose copy-and-paste research, or add your Anthropic API key under Setup.');
    const res = mode === 'api' ? await viaApi(prompt, opts, key) : await viaPaste(prompt, opts);
    cset(ck, res);
    if (opts.onText) opts.onText({ text: res.text, delta: res.text });
    return res;
  }
  sample.limits = async () => ({ maxPromptBytes: 262144, webSearch: true });

  // ------------------------------------------------------------ file save
  const downloads = {
    async save(o) {
      const blob = o.data instanceof Blob ? o.data : new Blob([o.data], { type: /\.html?$/i.test(o.filename) ? 'text/html' : 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = o.filename;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return { status: 'saved' };
    }
  };

  window.claude = { use: async n => ({ mcp, sample, downloads })[n] || null };

  // ------------------------------------------------------------ setup panel
  function setup() {
    const $ = id => document.getElementById(id);
    if (!$('setup')) return;
    const av = $('k-av'), ant = $('k-ant'), status = $('k-status');
    av.value = get(K.av); ant.value = get(K.ant);
    const mode = get(K.mode) || 'paste';
    (mode === 'api' ? $('rm-api') : $('rm-paste')).checked = true;
    const draw = () => {
      const m = $('rm-api').checked ? 'api' : 'paste';
      $('k-ant-row').hidden = m !== 'api';
      const ok = !!get(K.av);
      status.textContent = ok ? 'Price key saved' + (m === 'api' ? (get(K.ant) ? ' · Anthropic key saved' : ' · Anthropic key missing') : ' · research by copy and paste') : 'Add an Alpha Vantage key to start';
      status.className = ok ? 'ok' : 'need';
    };
    av.addEventListener('input', () => { put(K.av, av.value.trim()); draw(); });
    ant.addEventListener('input', () => { put(K.ant, ant.value.trim()); draw(); });
    ['rm-paste', 'rm-api'].forEach(id => $(id).addEventListener('change', () => { put(K.mode, $('rm-api').checked ? 'api' : 'paste'); draw(); }));
    $('k-show').addEventListener('click', () => { const t = av.type === 'password' ? 'text' : 'password'; av.type = t; ant.type = t; $('k-show').textContent = t === 'password' ? 'Show keys' : 'Hide keys'; });
    $('k-clear').addEventListener('click', () => { put(K.av, ''); put(K.ant, ''); av.value = ''; ant.value = ''; draw(); });
    // reachability check without any key: Alpha Vantage answers with a "missing key" message when the browser can reach it
    $('k-test').addEventListener('click', async () => {
      const out = $('k-test-out'); out.textContent = 'Checking…';
      try {
        const r = await fetch('https://www.alphavantage.co/query?function=SYMBOL_SEARCH&keywords=RELIANCE', { referrerPolicy: 'no-referrer', cache: 'no-store' });
        await r.text();
        out.textContent = 'Alpha Vantage is reachable from this browser.';
      } catch (e) {
        out.textContent = 'This browser could not reach Alpha Vantage. A firewall, VPN or ad blocker may be stopping it; try another network or browser.';
      }
    });
    $('setup').open = !get(K.av);
    draw();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
