// ─── STATE ────────────────────────────────────────────────────────────────────

const STORE_KEY = 'fxapp_v2';

function loadState() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function saveState() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(ST)); } catch {}
}

// Default rates in user-facing format (inverted edges store price-per-USDT)
const DEFAULT_RATES = {
  p2p_uah_usdt:  44.25,   // price: UAH per 1 USDT  (inverted edge)
  p2p_usdt_uah:  44.50,   // rate:  UAH you receive per 1 USDT
  p2p_pln_usdt:  3.61,    // price: PLN per 1 USDT  (inverted edge)
  p2p_usdt_pln:  3.50,    // rate:  PLN you receive per 1 USDT
  cash_usd_pln:  3.58,    // rate:  PLN you receive per 1 USD cash
};

let ST = loadState();
if (!ST.rates)                     ST.rates       = {};
if (!ST.history)                   ST.history     = [];
if (!ST.commHist)                  ST.commHist    = [];
if (ST.cashPremium === undefined)  ST.cashPremium = null;

// Pre-fill defaults for any key that doesn't have a valid saved value
for (const [k, v] of Object.entries(DEFAULT_RATES)) {
  if (!(parseFloat(ST.rates[k]) > 0)) ST.rates[k] = String(v);
}
saveState();

// ─── NODES ────────────────────────────────────────────────────────────────────

const NODE_LABEL = {
  UAH:   'UAH',
  USDT:  'USDT',
  USD_D: 'USD digital',
  USD_C: 'USD cash',
  EUR_D: 'EUR digital',
  PLN_D: 'PLN digital',
  PLN_C: 'PLN cash',
};

function nodeType(n) {
  if (n === 'USDT')      return 'crypto';
  if (n === 'UAH')       return 'fiat';
  if (n.endsWith('_C'))  return 'cash';
  return 'digital';
}

function pillHtml(n) {
  const cls = { crypto: 'crypto', cash: 'cash', fiat: 'fiat' }[nodeType(n)] || '';
  return `<span class="pill${cls ? ' ' + cls : ''}">${NODE_LABEL[n]}</span>`;
}

// ─── EDGES ────────────────────────────────────────────────────────────────────
//
// src types:
//   'manual'  — user enters the rate by hand (inverted=true: user enters price-per-USDT)
//   'live'    — ECB rate (auto-filled, optional manual override)
//   'premium' — USDT→USD_C: rate = 1 + cashPremium/100  (user earns the spread)
//   'fixed'   — hardcoded 1:1 equivalence, not user-editable

const EDGES = [
  // P2P / Binance
  // inverted=true: user enters price-per-USDT (e.g. 44.25), stored as-is, divided internally
  { from: 'UAH',   to: 'USDT',  key: 'p2p_uah_usdt',  label: 'Binance P2P', src: 'manual', inverted: true, unit: 'UAH / USDT' },
  { from: 'USDT',  to: 'UAH',   key: 'p2p_usdt_uah',  label: 'Binance P2P', src: 'manual',                 unit: 'UAH / USDT' },
  { from: 'PLN_D', to: 'USDT',  key: 'p2p_pln_usdt',  label: 'Binance P2P', src: 'manual', inverted: true, unit: 'PLN / USDT' },
  { from: 'USDT',  to: 'PLN_D', key: 'p2p_usdt_pln',  label: 'Binance P2P', src: 'manual',                 unit: 'PLN / USDT' },
  { from: 'USDT',  to: 'PLN_C', key: 'p2p_usdt_plnc', label: 'P2P cash',    src: 'manual',                 unit: 'PLN / USDT' },

  // USDT → USD cash: you earn a premium on the spread
  { from: 'USDT',  to: 'USD_C', key: 'usdt_usd_cash', label: 'Cash (+premium)', src: 'premium' },

  // USD cash → PLN cash: you enter this manually
  { from: 'USD_C', to: 'PLN_C', key: 'cash_usd_pln',  label: 'Cash exchange',   src: 'manual', unit: 'PLN / USD' },

  // PLN digital ↔ PLN cash: 1:1 equivalence
  { from: 'PLN_D', to: 'PLN_C', key: 'pln_d_to_c', label: 'PLN convert', src: 'fixed', fixedRate: 1 },
  { from: 'PLN_C', to: 'PLN_D', key: 'pln_c_to_d', label: 'PLN convert', src: 'fixed', fixedRate: 1 },

  // Revolut digital (ECB rates, optional override)
  { from: 'USD_D', to: 'EUR_D', key: 'rev_usd_eur', label: 'Revolut', src: 'live', liveKey: 'USD_EUR' },
  { from: 'USD_D', to: 'PLN_D', key: 'rev_usd_pln', label: 'Revolut', src: 'live', liveKey: 'USD_PLN' },
  { from: 'EUR_D', to: 'PLN_D', key: 'rev_eur_pln', label: 'Revolut', src: 'live', liveKey: 'EUR_PLN' },
  { from: 'EUR_D', to: 'USD_D', key: 'rev_eur_usd', label: 'Revolut', src: 'live', liveKey: 'EUR_USD' },
  { from: 'PLN_D', to: 'EUR_D', key: 'rev_pln_eur', label: 'Revolut', src: 'live', liveKey: 'PLN_EUR' },
  { from: 'PLN_D', to: 'USD_D', key: 'rev_pln_usd', label: 'Revolut', src: 'live', liveKey: 'PLN_USD' },
];

const RATE_GROUPS = [
  {
    id: 'p2p',
    title: 'P2P / Binance',
    badgeCls: 'b-amber', badgeLabel: 'manual',
    keys: ['p2p_uah_usdt', 'p2p_usdt_uah', 'p2p_pln_usdt', 'p2p_usdt_pln', 'p2p_usdt_plnc'],
  },
  {
    id: 'cash',
    title: 'Cash',
    badgeCls: 'b-amber', badgeLabel: 'manual',
    keys: ['cash_usd_pln'],
  },
  {
    id: 'revolut',
    title: 'Revolut (override ECB)',
    badgeCls: 'b-green', badgeLabel: 'live / ECB',
    keys: ['rev_usd_eur', 'rev_usd_pln', 'rev_eur_pln', 'rev_eur_usd', 'rev_pln_eur', 'rev_pln_usd'],
  },
];

// ─── LIVE RATES ───────────────────────────────────────────────────────────────

let liveR = {};
let rDate  = '';

function setStatus(s, msg) {
  const cls = s === 'ok' ? 'dot-ok' : s === 'loading' ? 'dot-ld' : 'dot-er';
  document.getElementById('sdot').className  = 'sdot ' + cls;
  document.getElementById('smsg').textContent = msg;
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

async function fetchRates() {
  setStatus('loading', 'fetching…');

  // Try primary, then CDN fallback
  async function fetchECB() {
    const d = await withTimeout(
      fetch('https://api.frankfurter.dev/v1/latest?from=USD&to=PLN,EUR').then(r => r.json()),
      8000,
    );
    rDate = d.date;
    return { PLN: d.rates.PLN, EUR: d.rates.EUR };
  }

  const [ecb, usdt] = await Promise.allSettled([
    fetchECB(),
    withTimeout(
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=usd').then(r => r.json()),
      8000,
    ),
  ]);

  if (ecb.status === 'fulfilled') {
    const { PLN, EUR } = ecb.value;
    liveR['USD_PLN'] = PLN;
    liveR['USD_EUR'] = EUR;
    liveR['PLN_USD'] = 1 / PLN;
    liveR['EUR_USD'] = 1 / EUR;
    liveR['EUR_PLN'] = PLN / EUR;
    liveR['PLN_EUR'] = EUR / PLN;
  }

  // USDT ≈ 1 USD; CoinGecko failure is silent
  liveR['USDT_USD'] = (usdt.status === 'fulfilled' ? usdt.value?.tether?.usd : null) || 1;

  applyFees();

  if (ecb.status === 'fulfilled') {
    setStatus('ok', 'rates · ' + rDate);
  } else {
    setStatus('error', 'rates failed — check connection');
  }

  renderAll();
}

function applyFees() {
  // USDT→USD_C: user earns a premium on top of 1:1 (good for user)
  liveR['USDT_USDC_prem'] = 1 + (ST.cashPremium || 0) / 100;
}

// ─── EDGE RATE ────────────────────────────────────────────────────────────────

function getEdgeRate(edge) {
  switch (edge.src) {
    case 'fixed':
      return edge.fixedRate;

    case 'premium':
      return liveR['USDT_USDC_prem'];

    case 'live': {
      const override = parseFloat(ST.rates[edge.key]);
      if (override > 0) return override;
      return liveR[edge.liveKey] || null;
    }

    case 'manual': {
      const v = parseFloat(ST.rates[edge.key]);
      if (!(v > 0)) return null;
      return edge.inverted ? 1 / v : v;
    }
  }
  return null;
}

// ─── GRAPH ────────────────────────────────────────────────────────────────────

function buildGraph() {
  const g = {};
  for (const e of EDGES) {
    const r = getEdgeRate(e);
    if (!r || r <= 0) continue;
    if (!g[e.from]) g[e.from] = [];
    g[e.from].push({ to: e.to, rate: r, edge: e });
  }
  return g;
}

// ─── PATH FINDER ──────────────────────────────────────────────────────────────
//
// Exhaustive DFS across all nodes (no hop limit that would cut off valid routes).
// With 7 nodes and cycle prevention the max depth is 6 hops — we set MAX_HOPS = 10
// so no useful path is ever cut short.
//
// Returns all distinct paths sorted best-first (highest cumulative rate first).

const MAX_HOPS = 10;

function findAllPaths(from, to) {
  const g = buildGraph();
  const results = [];

  function dfs(node, cumRate, path, trace, visited) {
    if (path.length > 1 && node === to) {
      results.push({ steps: [...path], edgeLabels: [...trace], rate: cumRate });
      return; // don't extend past destination
    }
    if (path.length - 1 >= MAX_HOPS) return;

    for (const nb of (g[node] || [])) {
      if (visited.has(nb.to)) continue;
      visited.add(nb.to);
      dfs(
        nb.to,
        cumRate * nb.rate,
        [...path, nb.to],
        [...trace, { label: nb.edge.label, from: node, to: nb.to, rate: nb.rate }],
        visited,
      );
      visited.delete(nb.to);
    }
  }

  dfs(from, 1, [from], [], new Set([from]));

  // Deduplicate by step signature and sort by output (best first)
  const seen = new Set();
  return results
    .filter(r => {
      const k = r.steps.join('→');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.rate - a.rate);
}

// ─── COMPARE TAB ──────────────────────────────────────────────────────────────

function recalc() {
  const amount = parseFloat(document.getElementById('amt').value) || 0;
  const from   = document.getElementById('cur-from').value;
  const to     = document.getElementById('cur-to').value;
  const area   = document.getElementById('compare-area');

  if (from === to) {
    area.innerHTML = '<div class="empty-state">Select different currencies.</div>';
    return;
  }

  const paths = findAllPaths(from, to);

  if (!paths.length) {
    area.innerHTML = '<div class="empty-state">No routes found — enter the required rates in the Rates tab.</div>';
    return;
  }

  const bestRate = paths[0].rate;

  let html = `<div class="sec-label-compare">${paths.length} route${paths.length !== 1 ? 's' : ''} · ${amount.toLocaleString()} ${NODE_LABEL[from]} → ${NODE_LABEL[to]}</div>`;
  html += '<div class="compare-grid">';

  paths.forEach((p, i) => {
    const out  = amount * p.rate;
    const diff = ((p.rate - bestRate) / bestRate * 100);
    const barW = i === 0 ? 100 : Math.max(4, p.rate / bestRate * 100);
    const isW  = i === 0;

    html += `<div class="rc${isW ? ' winner' : ''}">
      ${isW ? '<div class="win-tag">BEST</div>' : ''}
      <div class="rc-steps">${p.steps.map((s, si) => (si > 0 ? '<span class="arr">→</span>' : '') + pillHtml(s)).join('')}</div>
      <div class="rc-num-row">
        <span class="rc-num">${out.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
        <span class="rc-cur">${NODE_LABEL[to]}</span>
      </div>
      <div class="bar-track"><div class="bar-fill ${isW ? 'best' : 'lo'}" style="width:${barW.toFixed(1)}%"></div></div>
      <div class="rc-diff ${isW ? 'plus' : 'minus'}">${
        isW
          ? '✓ best route'
          : diff.toFixed(2) + '% · −' + Math.abs(out - amount * bestRate).toLocaleString('en-US', { maximumFractionDigits: 2 })
      }</div>
      <div class="breakdown">${p.edgeLabels.map(e => `<div class="brow">
        <span>${NODE_LABEL[e.from]} → ${NODE_LABEL[e.to]}</span>
        <span class="bmethod">${e.label}</span>
        <span class="brate">×${e.rate.toFixed(4)}</span>
      </div>`).join('')}</div>
      <button class="ghost sm" onclick='logRoute(${JSON.stringify({
        amount, from, to,
        steps: p.steps,
        result: out,
        label: p.edgeLabels.map(e => e.label).join(' → '),
      })}, this)' style="margin-top:2px;align-self:flex-start">Log</button>
    </div>`;
  });

  html += '</div>';
  area.innerHTML = html;
}

function logRoute(data, btn) {
  ST.history.unshift({ ...data, date: new Date().toISOString() });
  saveState();
  btn.textContent = 'Logged!';
  btn.disabled    = true;
  setTimeout(() => { btn.textContent = 'Log'; btn.disabled = false; }, 1500);
}

// ─── RATES TAB ────────────────────────────────────────────────────────────────

function renderRatesTab() {
  renderECBTable();
  renderRateGroups();
  renderPremiumBox();

  const el = document.getElementById('rates-date');
  if (rDate) el.textContent = 'ECB · ' + rDate + ' · Revolut fields override ECB automatically';
}

// ECB rates read-only display
function renderECBTable() {
  const badge = document.getElementById('ecb-badge');
  badge.textContent = rDate ? 'ECB · ' + rDate : 'waiting…';
  badge.className   = rDate ? 'badge b-green' : 'badge b-muted';

  const pairs = [
    { key: 'USD_PLN', label: '1 USD → PLN' },
    { key: 'EUR_PLN', label: '1 EUR → PLN' },
    { key: 'USD_EUR', label: '1 USD → EUR' },
    { key: 'EUR_USD', label: '1 EUR → USD' },
    { key: 'PLN_USD', label: '1 PLN → USD' },
    { key: 'PLN_EUR', label: '1 PLN → EUR' },
  ];

  document.getElementById('ecb-table').innerHTML =
    `<div class="ecb-grid">${pairs.map(p => {
      const v = liveR[p.key];
      return `<div class="ecb-row">
        <span class="ecb-label">${p.label}</span>
        <span class="ecb-val${v ? '' : ' empty'}">${v ? v.toFixed(4) : '—'}</span>
      </div>`;
    }).join('')}</div>`;
}

// P2P, Cash, and Revolut override cards
function renderRateGroups() {
  const container = document.getElementById('rates-groups');
  let html = '';

  RATE_GROUPS.forEach(grp => {
    const edges = EDGES.filter(e => grp.keys.includes(e.key));
    if (!edges.length) return;

    html += `<div class="rates-section">
      <div class="rates-section-title">${grp.title} <span class="badge ${grp.badgeCls}">${grp.badgeLabel}</span></div>
      <div class="rates-grid">`;

    edges.forEach(e => {
      const liveVal    = e.src === 'live' ? liveR[e.liveKey] : null;
      const saved      = ST.rates[e.key] || '';
      const hasValue   = saved && parseFloat(saved) > 0;
      const isDefault  = hasValue && String(DEFAULT_RATES[e.key]) === saved;
      const display    = hasValue ? saved : (liveVal ? liveVal.toFixed(4) : '');
      const inputCls   = liveVal && !hasValue ? 'live-filled' : hasValue && !isDefault ? 'edited' : '';
      const unitLabel  = e.unit ? `<span style="color:var(--muted2)">${e.unit}</span>` : '';
      const invertNote = e.inverted ? `<span style="color:var(--muted2);font-size:9px"> · price paid</span>` : '';

      html += `<div class="rate-card">
        <div class="rate-lbl">
          ${unitLabel}${invertNote}<br>
          <span style="color:var(--muted2);font-size:9px">${e.label} · ${NODE_LABEL[e.from]}→${NODE_LABEL[e.to]}</span>
        </div>
        <input type="number" step="0.01"
          class="${inputCls}"
          placeholder="${liveVal ? liveVal.toFixed(4) : DEFAULT_RATES[e.key] || 'enter rate'}"
          value="${display}"
          oninput="onRateEdit('${e.key}', this)">
        ${liveVal && !hasValue ? `<div class="rate-hint src">ECB: ${liveVal.toFixed(4)}</div>` : ''}
        ${liveVal &&  hasValue ? `<div class="rate-hint src">ECB: ${liveVal.toFixed(4)}</div>` : ''}
        ${isDefault ? `<div class="rate-hint">default</div>` : hasValue && !liveVal ? `<div class="rate-hint ok">saved</div>` : ''}
      </div>`;
    });

    html += '</div></div>';
  });

  container.innerHTML = html;
}

// Premium input for USDT→USD_C
function renderPremiumBox() {
  const inp  = document.getElementById('prem-input');
  const hint = document.getElementById('prem-hint');
  if (!inp) return;

  inp.value = ST.cashPremium != null ? ST.cashPremium : '';

  if (ST.cashPremium > 0) {
    const rate = liveR['USDT_USDC_prem'] || (1 + ST.cashPremium / 100);
    hint.textContent = `Effective: 1 USDT → ${rate.toFixed(5)} USD cash`;
    hint.className   = 'rate-hint ok';
  } else {
    hint.textContent = 'Enter the % you earn — e.g. 2.5 means 1 USDT → 1.025 USD cash';
    hint.className   = 'rate-hint';
  }
}

function savePremium() {
  const v = parseFloat(document.getElementById('prem-input').value);
  if (isNaN(v) || v < 0) return;
  ST.cashPremium = v;
  applyFees(); saveState(); renderPremiumBox(); recalc();
}

// Commission input for USDT→USD_D

function onRateEdit(key, inp) {
  const v = inp.value;
  if (!v || parseFloat(v) <= 0) {
    // restore default if one exists, otherwise clear
    const def = DEFAULT_RATES[key];
    if (def) {
      ST.rates[key] = String(def);
      inp.value = ST.rates[key];
    } else {
      delete ST.rates[key];
    }
    inp.classList.remove('edited');
  } else {
    ST.rates[key] = v;
    inp.classList.add('edited');
    inp.classList.remove('live-filled');
  }
  saveState(); applyFees(); recalc();
}

function resetRates() {
  if (!confirm('Reset all manual rate overrides?')) return;
  ST.rates = {};
  saveState(); renderRatesTab(); recalc();
}

// ─── HISTORY TAB ──────────────────────────────────────────────────────────────

function renderHistory() {
  const el = document.getElementById('hist-list');
  document.getElementById('hist-count').textContent = ST.history.length + ' logged';

  if (!ST.history.length) {
    el.innerHTML = '<div class="empty-state">No conversions logged yet.</div>';
    return;
  }

  el.innerHTML = ST.history.map((h, i) => `
    <div class="hist-item">
      <div style="flex:1">
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:5px">
          ${h.steps.map((s, si) => (si > 0 ? '<span class="arr">→</span>' : '') + pillHtml(s)).join('')}
        </div>
        <div style="font-size:10px;color:var(--muted);font-family:var(--mono)">${h.label || ''}</div>
        <div style="font-size:10px;color:var(--muted2);font-family:var(--mono);margin-top:2px">${new Date(h.date).toLocaleString()}</div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <div class="hist-result">${(+h.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${NODE_LABEL[h.from]}</div>
        <div class="hist-result"><em>→ ${(+h.result).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${NODE_LABEL[h.to]}</em></div>
        <button class="ghost sm" onclick="delHist(${i})" style="color:var(--red);margin-top:6px">Remove</button>
      </div>
    </div>`).join('');
}

function delHist(i) { ST.history.splice(i, 1); saveState(); renderHistory(); }
function clearHist() {
  if (!confirm('Clear all history?')) return;
  ST.history = []; saveState(); renderHistory();
}

// ─── TABS ─────────────────────────────────────────────────────────────────────

function switchTab(tab) {
  ['compare', 'rates', 'history'].forEach((name, i) => {
    const active = name === tab;
    document.querySelectorAll('.tab')[i].classList.toggle('active', active);
    const panel = document.getElementById('tab-' + name);
    panel.classList.toggle('active', active);
    panel.style.display = active ? 'block' : 'none';
  });
  if (tab === 'rates')   renderRatesTab();
  if (tab === 'history') renderHistory();
}

// ─── BOOT ─────────────────────────────────────────────────────────────────────

function renderAll() {
  recalc();
  const ratesVisible = document.getElementById('tab-rates').style.display !== 'none';
  if (ratesVisible) renderRatesTab();
}

document.getElementById('tab-rates').style.display   = 'none';
document.getElementById('tab-history').style.display = 'none';

fetchRates();
