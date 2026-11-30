// Token Radar dashboard (radar-2): the board, the detail view, the live reference table,
// and a what-if sandbox for the value model. Static page, no network, no fetch: the data arrives
// as window.RADAR in data.js, written by main.ts from the same board the entry submits.
//
// The submitted board is the formula at its default dials. Moving a dial recomputes every implied
// value with the same function and re-ranks the table live; it changes nothing submitted. The
// formula, in the page's own words:
//
//   implied = TVL x base x (1 + growth x weight) x (0.55 + patience x min(age, 3y) / 3y)
//             x (1 + 0.05 x extra chains, at most 4)
//
// growth is the 7-day TVL change, clamped to -50%..+100%. Age is days since the protocol was first
// tracked; unknown ages count as 365 days. A row's detail view shows each multiplier, so any reader
// can check the arithmetic behind its rank.

(function () {
  'use strict';
  var R = window.RADAR;
  if (!R || !Array.isArray(R.rows)) {
    document.body.textContent = 'Token Radar: no data. Run main.ts to write data.js beside this page.';
    return;
  }

  // ---------- small helpers ----------

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.?0+$/, '') + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1).replace(/\.?0+$/, '') + 'K';
    return '$' + String(Math.round(n));
  }
  function moneyFull(n) {
    if (n == null) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n == null) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function ageText(days) {
    if (days == null) return '—';
    if (days < 30) return days + 'd';
    if (days < 365) return (days / 30).toFixed(1).replace(/\.?0+$/, '') + 'mo';
    return (days / 365).toFixed(1).replace(/\.?0+$/, '') + 'y';
  }
  function $(id) { return document.getElementById(id); }

  // ---------- the model, the same function main.ts runs ----------

  function impliedValue(row, m) {
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d == null ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days == null ? m.unknown_age_days : row.age_days;
    var patience = m.patience_floor + (Math.min(Math.max(age, 0), m.patience_days) / m.patience_days) * m.patience_range;
    var breadth = 1 + m.breadth_step * Math.min(Math.max(row.chains.length - 1, 0), m.breadth_max_extra);
    return {
      implied: Math.max(1, Math.round(row.tvl_usd * m.base_multiple * growthMult * patience * breadth)),
      growthMult: growthMult, patience: patience, breadth: breadth,
      base: row.tvl_usd * m.base_multiple, growthPct: growth
    };
  }

  // ---------- state ----------

  var model = JSON.parse(JSON.stringify(R.model));
  var defaults = JSON.parse(JSON.stringify(R.model));
  var whatIf = false;
  var selected = null;
  var state = { q: '', category: '', chain: '', minTvl: 0, watchlist: false, sort: 'rank' };

  // ---------- header ----------

  var stats = [
    ['Protocols', R.rows.length + ' ranked'],
    ['Watchlist', String(R.watchlist_size)],
    ['Snapshot', String(758)],
    ['Live reference', String(R.live_size)]
  ];
  $('hero-stats').innerHTML = stats.map(function (s) {
    return '<div><dt>' + esc(s[0]) + '</dt><dd>' + esc(s[1]) + '</dd></div>';
  }).join('');
  $('src-line').textContent = 'Snapshot as of ' + R.as_of + ' · DefiLlama public protocols feed · '
    + 'watchlist floor ' + moneyFull(R.floor_usd) + ' · values in US dollars.';

  // ---------- filter controls ----------

  function fillSelect(el, values) {
    values.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = v;
      el.appendChild(o);
    });
  }
  var cats = [], chains = [];
  R.rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  fillSelect($('f-category'), cats);
  fillSelect($('f-chain'), chains);

  // ---------- the board ----------

  function viewRows() {
    var q = state.q.trim().toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (state.watchlist && !r.watchlist) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
    var scored = rows.map(function (r) {
      return { row: r, v: whatIf ? impliedValue(r, model) : null };
    });
    var key = state.sort;
    scored.sort(function (a, b) {
      if (key === 'implied') return (b.v ? b.v.implied : b.row.implied_value_usd) - (a.v ? a.v.implied : a.row.implied_value_usd);
      if (key === 'tvl') return b.row.tvl_usd - a.row.tvl_usd;
      if (key === 'growth') return (b.row.change_7d || 0) - (a.row.change_7d || 0);
      if (key === 'age') return (b.row.age_days || 0) - (a.row.age_days || 0);
      return a.row.rank - b.row.rank;
    });
    return scored;
  }

  function growthCell(n) {
    if (n == null) return '<td class="num flat">—</td>';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
    return '<td class="num ' + cls + '">' + esc(pct(n)) + '</td>';
  }

  function renderBoard() {
    var scored = viewRows();
    var body = $('board-body');
    var html = scored.map(function (s, i) {
      var r = s.row;
      var shownRank = whatIf ? i + 1 : r.rank;
      var shownValue = whatIf ? s.v.implied : r.implied_value_usd;
      var badge = shownRank <= 3 ? 'rank-badge top' : 'rank-badge';
      return '<tr data-slug="' + esc(r.slug) + '"' + (selected === r.slug ? ' class="sel"' : '') + '>'
        + '<td><span class="' + badge + '">' + shownRank + '</span></td>'
        + '<td><span class="pname">' + esc(r.name) + '</span> <span class="pslug">' + esc(r.slug) + '</span>'
        + (r.watchlist ? '<span class="tag">WATCHLIST</span>' : '') + '</td>'
        + '<td>' + esc(r.category || '—') + '</td>'
        + '<td>' + esc(r.chains.slice(0, 3).join(', ') || '—') + '</td>'
        + '<td class="num">' + esc(money(r.tvl_usd)) + '</td>'
        + growthCell(r.change_7d)
        + '<td class="num">' + esc(ageText(r.age_days)) + '</td>'
        + '<td class="num val">' + esc(money(shownValue)) + '</td></tr>';
    }).join('');
    body.innerHTML = html;
    $('empty').hidden = scored.length > 0;
    $('count').textContent = 'Showing ' + scored.length + ' of ' + R.rows.length + ' protocols'
      + (whatIf ? ' · what-if ranking' : '');
  }

  $('board-body').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });

  // ---------- detail view ----------

  function factor(label, value, pctWidth) {
    return '<div class="factor"><b>' + esc(label) + '</b><span>' + esc(value) + '</span>'
      + '<div class="bar"><i style="width:' + Math.max(4, Math.min(100, pctWidth)) + '%"></i></div></div>';
  }

  function openDetail(slug) {
    var r = null;
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) r = R.rows[i];
    if (!r) return;
    selected = slug;
    var v = impliedValue(r, whatIf ? model : defaults);
    $('d-name').textContent = '#' + r.rank + ' ' + r.name;
    $('d-sub').textContent = (r.category || 'Uncategorized') + ' · ' + (r.chains.join(', ') || 'no chain listed')
      + ' · TVL ' + moneyFull(r.tvl_usd) + ' · tracked since ' + (r.listed_at || 'unknown')
      + (r.watchlist ? ' · on the $50M watchlist' : ' · below the watchlist floor')
      + ' · records no token.';
    var base = r.tvl_usd * (whatIf ? model.base_multiple : defaults.base_multiple);
    $('d-breakdown').innerHTML =
      factor('Base · TVL × ' + (whatIf ? model.base_multiple : defaults.base_multiple), money(base), Math.min(100, base / 5e8 * 100))
      + factor('Growth ×' + v.growthMult.toFixed(2), pct(v.growthPct) + ' over 7 days', (v.growthMult - 0.6) / 1.2 * 100)
      + factor('Patience ×' + v.patience.toFixed(2), ageText(r.age_days) + ' with no token', (v.patience - 0.55) / 0.45 * 100)
      + factor('Breadth ×' + v.breadth.toFixed(2), r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's'), (v.breadth - 1) / 0.2 * 100)
      + factor('Implied value', moneyFull(whatIf ? v.implied : r.implied_value_usd), 100);
    $('d-steps').innerHTML = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    $('detail').hidden = false;
    try { history.replaceState(null, '', '?detail=' + encodeURIComponent(slug)); } catch (e) {}
    renderBoard();
    if (!/noscroll=1/.test(location.search + location.hash)) {
      $('detail').scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }

  $('d-close').addEventListener('click', function () {
    selected = null;
    $('detail').hidden = true;
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    renderBoard();
  });

  // ---------- live reference table ----------

  $('live-body').innerHTML = R.live.map(function (p) {
    return '<tr><td><span class="pname">' + esc(p.name) + '</span> <span class="pslug">' + esc(p.slug) + '</span></td>'
      + '<td>' + esc(p.category || '—') + '</td>'
      + '<td class="num">' + esc(money(p.tvl_usd)) + '</td>'
      + '<td class="num">' + esc(p.mcap_usd == null ? '—' : money(p.mcap_usd)) + '</td>'
      + growthCell(p.change_7d) + '</tr>';
  }).join('');

  // ---------- controls ----------

  function bind(id, ev, fn) { $(id).addEventListener(ev, fn); }
  bind('q', 'input', function (e) { state.q = e.target.value; renderBoard(); });
  bind('f-category', 'change', function (e) { state.category = e.target.value; renderBoard(); });
  bind('f-chain', 'change', function (e) { state.chain = e.target.value; renderBoard(); });
  bind('f-tvl', 'change', function (e) { state.minTvl = Number(e.target.value); renderBoard(); });
  bind('f-watchlist', 'change', function (e) { state.watchlist = e.target.checked; renderBoard(); });
  bind('f-sort', 'change', function (e) { state.sort = e.target.value; renderBoard(); });

  // ---------- the sandbox ----------

  function syncDials() {
    $('d-base').value = model.base_multiple;
    $('d-growth').value = model.growth_weight;
    $('d-patience').value = model.patience_range;
    $('o-base').textContent = model.base_multiple.toFixed(2);
    $('o-growth').textContent = model.growth_weight.toFixed(2);
    $('o-patience').textContent = model.patience_range.toFixed(2);
    $('f-base').textContent = model.base_multiple.toFixed(2);
    $('f-growth').textContent = model.growth_weight.toFixed(2);
    $('f-patience').textContent = model.patience_range.toFixed(2);
  }
  function checkWhatIf() {
    whatIf = model.base_multiple !== defaults.base_multiple
      || model.growth_weight !== defaults.growth_weight
      || model.patience_range !== defaults.patience_range;
    $('model-reset').hidden = !whatIf;
    var note = $('sandbox-note');
    note.classList.toggle('whatif', whatIf);
    note.textContent = whatIf
      ? 'What-if ranking: the dials moved, so the board below is re-ranked live. Press “Back to the submitted board” to restore it.'
      : 'The dials are a what-if sandbox: moving one re-ranks the board live. The submitted board is the formula at its default dials.';
  }
  bind('d-base', 'input', function (e) { model.base_multiple = Number(e.target.value); syncDials(); checkWhatIf(); renderBoard(); });
  bind('d-growth', 'input', function (e) { model.growth_weight = Number(e.target.value); syncDials(); checkWhatIf(); renderBoard(); });
  bind('d-patience', 'input', function (e) { model.patience_range = Number(e.target.value); syncDials(); checkWhatIf(); renderBoard(); });
  bind('model-reset', 'click', function () {
    model = JSON.parse(JSON.stringify(defaults));
    syncDials(); checkWhatIf(); renderBoard();
    if (selected) openDetail(selected);
  });

  // ---------- deep links: ?detail=slug, ?watchlist=1, ?category=X ----------
  // Query strings, not fragments: a fragment would make the browser scroll on load
  // and fight the detail view's own scroll. Fragments are still read for old links.

  (function deepLink() {
    var query = (location.search || '').replace(/^\?/, '') + '&' + (location.hash || '').replace(/^#/, '');
    if (!query.replace(/&/g, '')) return;
    var parts = query.split('&');
    var detail = null;
    parts.forEach(function (part) {
      var kv = part.split('=');
      var k = decodeURIComponent(kv[0] || '');
      var v = decodeURIComponent(kv[1] || '');
      if (k === 'watchlist' && v === '1') { state.watchlist = true; $('f-watchlist').checked = true; }
      if (k === 'category' && v) { state.category = v; $('f-category').value = v; }
      if (k === 'detail' && v) detail = v;
    });
    if (detail) openDetail(detail);
  })();

  syncDials();
  checkWhatIf();
  renderBoard();
})();
