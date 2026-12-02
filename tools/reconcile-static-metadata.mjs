import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeFilterOptionOrder } from './normalize-filter-options.mjs';
import { writeGenerated } from './write-generated.mjs';
import '../tmgh-statistics-core.js';

const root = path.resolve(import.meta.dirname, '..');
function writeIfChanged(file, html) {
  writeGenerated(path.join(root, file), html);
}
const decode = s => String(s || '').replace(/&amp;/g, '&').replace(/&#0*39;|&#x27;/gi, "'").replace(/&quot;/g, '"');
const esc = s => decode(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const attr = (s, k) => decode(s.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1] || '');
const playerRows = h => [...h.matchAll(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(m => m[0]);
const distinct = (rows, key) => new Set(rows.map(r => attr(r, key)).filter(Boolean));
const setStat = (html, id, value) => html.replace(new RegExp(`(<strong id="${id}">)[^<]*(<\\/strong>)`), (_, a, b) => a + value + b);
const cell = (row, name) => row.match(new RegExp(`<td[^>]*data-label="${name}"[^>]*>([\\s\\S]*?)<\\/td>`))?.[1] || '';
function options(html, id, values) {
  return html.replace(new RegExp(`(<select[^>]*id="${id}"[^>]*>)([\\s\\S]*?)(<\\/select>)`), (_, a, body, b) => {
    const first = body.match(/<option\b[^>]*>[\s\S]*?<\/option>/)?.[0] || '<option value="">Összes</option>';
    return a + first + [...values].map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('') + b;
  });
}
export function reconcileMetadata() {
  const files = { matches: 'All Seen Matches.html', top5: 'TOP 5 players Seen Live.html', capped: 'Capped Players Seen Live.html', tournaments: 'Euro-WC Players Seen Live.html', romanian: 'Romanian Club-National Players Seen Live.html' };
  if (fs.existsSync(path.join(root, 'All Players Seen Live.html'))) files.allplayers = 'All Players Seen Live.html';
  const counts = {};
  const statisticsPath = path.join(root, 'tools', 'seen-statistics.json');
  const seenStatistics = fs.existsSync(statisticsPath) ? JSON.parse(fs.readFileSync(statisticsPath, 'utf8')) : null;
  const youthMatches = new Set((seenStatistics?.matches || []).filter(globalThis.TMGHStatistics.isYouthInternational).map(m => m.id));
  for (const [mode, file] of Object.entries(files)) {
    let html = fs.readFileSync(path.join(root, file), 'utf8');
    if (['top5','capped','tournaments','romanian'].includes(mode)) {
      html = html.replace(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>\n?/g, row =>
        youthMatches.has(attr(row, 'data-match-id') || row.match(/spielbericht\/(\d+)/)?.[1]) ? '' : row);
      if (mode === 'romanian') {
        const byPlayer = new Map();
        for (const row of playerRows(html)) {
          const id = attr(row,'data-player-id');
          if (!byPlayer.has(id)) byPlayer.set(id,new Set());
          if (attr(row,'data-club')) byPlayer.get(id).add(attr(row,'data-club'));
        }
        html = html.replace(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g, row => {
          const n = byPlayer.get(attr(row,'data-player-id')).size;
          return row.replace(/data-team-count="\d+"/, `data-team-count="${n}"`).replace(/\d+ különböző látott klub/g,`${n} különböző látott klub`);
        });
      }
    }
    const rows = mode === 'matches' ? [...html.matchAll(/<tr\b[^>]*data-home-club-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(m => m[0]) : playerRows(html);
    const players = distinct(rows, 'data-player-id').size;
    counts[mode] = rows.length;
    html = html.replace(/(data-page-status\b[^>]*>)[\s\S]*?(<\/div>)/g, (_, a, b) => `${a}1–${Math.min(50, rows.length)} / ${rows.length} sor${b}`)
      .replace(/(data-page-total>)\d+(<\/span>)/g, (_, a, b) => a + Math.max(1, Math.ceil(rows.length / 50)) + b);
    if (mode === 'matches') {
      const stats = { 'Mérkőzések': rows.length, 'Nézőszám ismert': rows.filter(r => attr(r, 'data-attendance-known') === '1').length, 'Mindkét akkori MV ismert': rows.filter(r => /€/.test(cell(r, 'Hazai akkori MV')) && /€/.test(cell(r, 'Vendég akkori MV'))).length, 'Stadionországok': distinct(rows, 'data-country').size };
      for (const [label, n] of Object.entries(stats)) html = html.replace(new RegExp(`(<span>${label}<\\/span><strong[^>]*>)\\d+(<\\/strong>)`), (_, a, b) => a + n + b);
    } else if (mode === 'top5' || mode === 'capped') {
      html = setStat(setStat(html, 'stat-players', players), 'stat-rows', rows.length);
      if (seenStatistics) html = setStat(html, 'stat-pool', new Set(seenStatistics.appearances.map(a => a.player)).size);
      html = html.replace(/(<div class="filter-summary" id="filter-summary">)[\s\S]*?(<\/div>)/, (_, a, b) => `${a}${players} játékos · ${rows.length} meccssor${b}`);
      for (const [id, key] of [['filter-season', 'data-season'], ['filter-seen-club', 'data-seen-club'], ['filter-nationality', 'data-nationality'], ['filter-competition', 'data-competition']]) html = options(html, id, distinct(rows, key));
    } else if (mode === 'romanian' || mode === 'allplayers') {
      for (const [id, n] of Object.entries({ statPlayers: players, statRows: rows.length, statClubs: distinct(rows, 'data-club').size, statCompetitions: distinct(rows, 'data-competition').size })) html = setStat(html, id, n);
      for (const key of ['nationality', 'club', 'competition', 'season', 'round']) html = options(html, key, distinct(rows, `data-${key}`));
    } else {
      const previous = html.match(/const STATS = (\{[^\n]+\});/);
      if (!previous) throw new Error('Hiányzó tornaszámlálók');
      const stats = JSON.parse(previous[1]);
      for (const [key, stat] of Object.entries(stats)) {
        const selected = key === 'all' ? rows : rows.filter(r => attr(r, 'data-tournament') === key);
        stat.rows = selected.length;
        stat.uniquePlayers = distinct(selected, 'data-player-id').size;
        stat.uniqueMemberships = new Set(selected.map(r => `${attr(r, 'data-player-id')}|${attr(r, 'data-tournament')}`)).size;
        stat.coverage = key === 'all' ? null : (100 * stat.uniquePlayers / stat.officialRosterTotal).toFixed(2);
      }
      html = html.replace(previous[0], `const STATS = ${JSON.stringify(stats)};`);
      for (const [i, n] of [stats.all.uniquePlayers, stats.all.uniqueMemberships, rows.length, Object.keys(stats).length - 1].entries()) html = setStat(html, `stat-value-${i + 1}`, n);
      for (const [id, key] of [['season-filter', 'data-season'], ['club-filter', 'data-seen-club'], ['nationality-filter', 'data-nationality']]) html = options(html, id, distinct(rows, key));
    }
    writeIfChanged(file, normalizeFilterOptionOrder(html));
  }
  for (const [mode, file] of [['playerstats', 'Player Statistics.html'], ['teamstats', 'Team Statistics.html']]) {
    if (fs.existsSync(path.join(root, file))) counts[mode] = Number(fs.readFileSync(path.join(root, file), 'utf8').match(/data-stat-count="(\d+)"/)?.[1] || 0);
  }
  for (const hubFile of ['index.html', 'TM Groundhopping Hub.html']) {
    // The descriptive hub is the canonical template, not a stale index copy.
    let html = fs.readFileSync(path.join(root, 'TM Groundhopping Hub.html'), 'utf8');
    html = html.replace(/description:'\d+ mérkőzés összehasonlító táblázata'/, `description:'${counts.matches} mérkőzés összehasonlító táblázata'`);
    html = html.replace(/(<span>Oldalak<\/span><strong>)\d+(<\/strong>)/, (_, a, b) => a + Object.keys(counts).length + b);
    html = html.replace(/(<div class="summary-card"><span>Táblázatsor<\/span><strong>)[\d\s]+(<\/strong>)/, (_, a, b) => a + Object.values(counts).reduce((n, c) => n + c, 0).toLocaleString('hu-HU', { useGrouping: 'always' }) + b);
    for (const [mode, n] of Object.entries(counts)) html = html.replace(new RegExp(`(id:'${mode}'[\\s\\S]*?meta:')[\\d\\s]+ (sor|mérkőzés|játékos|csapat)'`), (_, a, unit) => a + n.toLocaleString('hu-HU', { useGrouping: 'always' }) + ' ' + unit + "'");
    writeIfChanged(hubFile, html);
  }
  return counts;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(reconcileMetadata());
