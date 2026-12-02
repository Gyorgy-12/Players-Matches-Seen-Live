import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeGenerated } from './write-generated.mjs';
import { sortRowsByPeak } from './refresh-current-data.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dataFile = path.join(import.meta.dirname, 'seen-statistics.json');
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const profileAliases = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'sources', 'manual-player-profiles-2026-12-02.json'), 'utf8')).aliases;
const retiredPlayerIds = new Set(['local-baciu-sanatatea', 'local-romario-benzar']);
data.players = data.players.filter(p => !retiredPlayerIds.has(p.id));
data.appearances = data.appearances.filter(a => !retiredPlayerIds.has(a.player));
const fixtures = new Map(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'verified-off-transfermarkt-fixtures.json'), 'utf8')).map(m => [m.id, m]));
const today = 'local-2026-11-27-u-cluj-sepsi';
const roster = [
  ['935015','6429'],['229625','6429'],['600151','6429'],['331971','6429'],['64126','6429'],['605547','6429'],['220816','6429'],['798972','6429'],['699171','6429'],['685795','6429'],['457738','6429'],
  ['168278','54585'],['468272','54585'],['406429','54585'],['693029','54585'],['671648','54585'],['860352','54585'],['1338731','54585'],['823719','54585'],['806193','54585'],['212718','54585'],['266865','54585'],
  ['477923','6429'],['880840','6429'],['859536','6429'],['399551','6429'],['418654','54585'],['637514','54585'],['1250111','54585'],['813000','54585'],['396320','54585']
];
const extras = [
  ['224170','39835','local-2026-05-01-sanatatea-poli'],
  ['703147','113127','local-2026-09-23-gheorgheni-onesti'],
  ['97532','113127','local-2022-06-25-gheorgheni-mse']
];
const cup = 'local-2026-12-01-spartac-u-cluj';
const onesti = 'local-2026-09-23-gheorgheni-onesti';
const mse = 'local-2022-06-25-gheorgheni-mse';
const ciucas = 'local-2025-04-18-gheorgheni-ciucas';
const poli = 'local-2026-05-01-sanatatea-poli';
const names = (team, match, list) => list.map(([player, name]) => ({ player, name, team, match }));
const spartac = names('60790', cup, [
  ['210094','Ciprian Stanciu'], ['local-mihai-ciontos','Mihai Ciontoș'], ['local-matei-dragan','Matei Drăgan'],
  ['local-vlad-istrate','Vlad Istrate'], ['local-stefan-bacanu','Ștefan Băcanu'], ['local-deian-geana','Deian Geană'],
  ['local-andrei-coseru','Andrei Coșeru'], ['local-giovanni-petcu','Giovanni Petcu'], ['local-razvan-stanga','Răzvan Stângă'],
  ['local-andrei-ohaci','Andrei Ohaci'], ['local-rares-mirea','Rareș Mirea'],
  // LiveScore's match events distinguish these five from unused substitutes.
  ['local-tiberiu-cazacu','Tiberiu Cazacu'], ['local-darius-dumitrescu-spartac','Darius Dumitrescu'],
  ['local-luca-arhire','Luca Arhire'], ['local-juan-codescu','Juan Alberto Codescu'], ['local-petre-marinescu','Petre Marinescu']
]);
// Match lineups and substitutions: PressAlert and Renașterea bănățeană.
const additional = [
  ...names('34972', poli, [
    ['158839','Cristian Bălgrădean'], ['local-stefan-rusu-sanatatea','Ștefan Rusu'], ['local-milchis-sanatatea','Milchiș'],
    ['local-vlad-farcasan','Vlad Fărcășan'], ['local-tobias-horn','Tobias Horn'], ['local-denis-paul','Denis Paul'],
    ['local-angelo-crisan','Angelo Crișan'], ['local-darius-vescan','Darius Vescan'], ['1121953','Gaddo Abubakar'],
    ['1250110','Alin Baciu'], ['local-alexandru-pop-sanatatea','Alexandru Pop'],
    ['local-andrei-dinescu','Andrei Dinescu'], ['1339277','Yuh Moses'], ['1339271','Mihai Bonț'], ['local-dorin-goga','Dorin Goga']
  ]),
  ...names('39835', poli, [
    ['local-sebastian-micu','Sebastian Micu'], ['local-aurel-vlaicu','Aurel Vlaicu'], ['local-calin-toma','Călin Toma'],
    ['164231','Romario Benzar'], ['local-iosif-liviu-rotariu','Iosif Liviu Rotariu'],
    ['local-catalin-gogor','Cătălin Gogor'], ['local-eric-adam','Eric Adam'], ['local-robert-burlacu-luca','Robert Burlacu-Luca'],
    ['local-fabian-marincu','Fabian Marincu'], ['local-godberg-cooper','Godberg Cooper'],
    ['local-ion-vasluian','Ion Vasluian'], ['local-calin-fazekas','Călin Fazekas'], ['local-raul-haiduc','Raul Haiduc']
  ]),
  ...names('113127', ciucas, [
    ['1432068','Norbert László'], ['local-zsolt-nagy-gheorgheni','Zsolt Nagy'], ['local-zsombor-peter','Zsombor Péter'],
    ['local-luca-iordache','Luca Iordache'], ['639141','Balázs Csiszér'], ['489347','László Kovács'],
    // The club's match report (reproduced by Sport.ro) gives the XI and all five players who came on.
    ['local-alpar-bartok','Alpár Bartók'], ['local-marius-barabas','Marius Bărăbaș'], ['1008607','Dragoș Circa'],
    ['97532','Andrei Ţepeş'], ['local-tibor-csala','Tibor Csala'], ['local-robert-csala','Robert Csala'],
    ['local-czimbalmos','Zalán Czimbalmos'], ['local-marvin-albert','Márvin Albert'],
    ['local-ilie-gheorgheni','Ilie'], ['local-fazakas-gheorgheni','Fazakas']
  ])
];
const newPlayers = [
  ['418654','Victor Daguin','France'],
  ['935028','Denis Moldovan','Romania'], ['723823','Vlad Rafailă','Romania'], ['1345660','Lukas Pall','Romania'],
  ...spartac.map(a => [a.player, a.name, 'Romania']),
  ...additional.map(a => [a.player, a.name, ['158839','1250110','164231','1008607','local-marius-barabas','local-alpar-bartok'].includes(a.player) ? 'Romania' : '']),
  ['local-vorga','Hunor-Norbert Vorga','Hungary'], ['local-tancau','Patrick Tancău','Romania'],
  ['local-bena','Laurențiu Bena','Romania'],
  ['1494872','János Jánosi','Romania'], ['489347','László Kovács','Romania'],
  ['local-czimbalmos','Zalán Czimbalmos',''], ['local-alexandru-oprea','Alexandru Oprea',''],
  ['local-tamas-moldovan','Tamás Moldován',''], ['local-andrei-moldovan-mse','Andrei Moldovan',''],
  ['123230','Vlad Bujor','Romania'], ['local-zoltan-mihaly','Zoltán Mihály','']
];
const records = [
  ...roster.map(([player, team]) => ({ player, team, match: today })),
  ...extras.map(([player, team, match]) => ({ player, team, match })),
  ...['935028','1040558','238947','605547','992826','699171','399551','1028313','859536','685795','880840','1345660','477923','937064','723823'].map(player => ({ player, team:'6429', match:cup })),
  ...spartac.map(({ player, team, match }) => ({ player, team, match })),
  ...additional.map(({ player, team, match }) => ({ player, team, match })),
  ...['315278','1580686','703743','608496','97532','948496','1458879','1062273','local-vorga','local-tancau','local-bena','1494872','489347','1494180'].map(player => ({ player, team:'113127', match:onesti })),
  { player:'local-czimbalmos', team:'113127', match:mse },
  ...['local-alexandru-oprea','local-tamas-moldovan','local-andrei-moldovan-mse','123230','534441','local-zoltan-mihaly'].map(player => ({ player, team:'local-mse-1898', match:mse }))
];
assert.equal(new Set(records.map(a => `${a.player}|${a.match}`)).size, records.length);
data.players.push(...newPlayers.map(([id,name,nationality]) => ({id,name,nationality})).filter(p => !data.players.some(old => old.id === p.id || old.id === profileAliases[p.id])));
const events = {
  '806193': { goals:1, yellow:1 }, '823719': { assists:1 }, '457738': { yellow:1 }, '418654': { yellow:1 },
  '224170': { goals:1 }, '703147': { goals:1 }, '97532': { goals:1, penalties:1, penaltyGoals:0 }
};
const cupEvents = {
  '859536':{goals:2}, '685795':{goals:2}, '880840':{goals:2}, '1345660':{goals:3},
  '1028313':{assists:2}, '399551':{assists:1}, '477923':{assists:1}, '605547':{assists:1}, '699171':{assists:1},
  '1202425':{yellow:1}, '1040558':{yellow:1}
};
const mseEvents = {
  'local-czimbalmos':{goals:2}, 'local-alexandru-oprea':{goals:1}, 'local-tamas-moldovan':{goals:1},
  'local-andrei-moldovan-mse':{goals:1}, '123230':{goals:2}, '534441':{goals:1}, 'local-zoltan-mihaly':{red:1}
};
const ciucasEvents = {
  '1432068':{goals:2}, 'local-zsolt-nagy-gheorgheni':{goals:2}, 'local-zsombor-peter':{goals:2},
  'local-luca-iordache':{goals:1}, '639141':{goals:1}, '489347':{goals:1}
};
// Null means the lineup/substitution list for that side could not be verified.
const verifiedLineups = new Map([
  [today, { starters:[11,11], substitutes:[4,5] }],
  [cup, { starters:[11,11], substitutes:[5,4] }],
  [poli, { starters:[11,11], substitutes:[4,3] }],
  [ciucas, { starters:[11,null], substitutes:[5,null] }],
  [onesti, { starters:[11,null], substitutes:[4,null] }]
]);
for (const a of records) {
  if (data.appearances.some(old => (old.player === a.player || old.player === profileAliases[a.player]) && old.match === a.match)) continue;
  assert.ok(data.players.some(p => p.id === a.player), `Ismeretlen játékos: ${a.player}`);
  const e = a.match === cup ? cupEvents[a.player] : a.match === ciucas ? ciucasEvents[a.player] : a.match === onesti ? ({'1458879':{goals:1},'703147':{goals:1}})[a.player] : mseEvents[a.player] ?? events[a.player];
  data.appearances.push({ ...a, minutes:null, known:false, goals:e?.goals ?? null, assists:e?.assists ?? null, ownGoals:null, yellow:e?.yellow ?? null, red:e?.red ?? null, secondYellow:null, penalties:e?.penalties ?? null, penaltyGoals:e?.penaltyGoals ?? null, penaltiesWon:null, penaltiesCaused:null });
}
for (const m of fixtures.values()) {
  const coverage = data.coverage.find(c => c.match === m.id);
  const seen = data.appearances.filter(a => a.match === m.id);
  coverage.players = seen.length; coverage.unknown = seen.filter(a => !a.known).length;
  coverage.homeGoals = seen.filter(a => a.team === m.home).reduce((n,a) => n + (a.goals || 0), 0);
  coverage.awayGoals = seen.filter(a => a.team === m.away).reduce((n,a) => n + (a.goals || 0), 0);
  coverage.scorers = [m.home, m.away].map(team => seen.filter(a => a.team === team && a.goals > 0).length);
  const lineup = verifiedLineups.get(m.id);
  if (lineup) {
    [m.home, m.away].forEach((team,i) => {
      if (lineup.starters[i] != null) assert.equal(seen.filter(a => a.team === team).length, lineup.starters[i] + lineup.substitutes[i]);
    });
    Object.assign(coverage, lineup);
  }
  coverage.complete = false;
}
const esc = value => String(value ?? '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const attr = (row, key) => row.match(new RegExp(`\\b${key}="([^"]*)"`))?.[1] || '';
const setAttr = (row, key, value) => row.replace(new RegExp(`(\\b${key}=")[^"]*(")`), (_, a, b) => a + esc(value) + b);
const rowId = row => attr(row, 'data-player-id');
const files = ['TOP 5 players Seen Live.html', 'Capped Players Seen Live.html', 'Euro-WC Players Seen Live.html', 'Romanian Club-National Players Seen Live.html', 'All Players Seen Live.html'];
const byId = new Map(data.players.map(p => [p.id, p]));
const allProfiles = new Map([...fs.readFileSync(path.join(root, files.at(-1)), 'utf8').matchAll(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(([row]) => [rowId(row), row]));
function syncProfile(row, profile) {
  for (const key of ['data-status','data-current-mv','data-peak']) row = setAttr(row,key,attr(profile,key));
  for (const label of ['Mostani klub / státusz','Jelenlegi MV','All-time Peak MV','Peak MV klub']) {
    const pattern = new RegExp(`(<td[^>]*data-label="${label}"[^>]*>)([\\s\\S]*?)</td>`);
    row = row.replace(pattern, (_, open) => open + (profile.match(pattern)?.[2] ?? '') + '</td>');
  }
  return row;
}
function clone(row, a, file, fresh) {
  const m = fixtures.get(a.match), p = byId.get(a.player), club = data.teams[a.team];
  if (fresh) {
    row = setAttr(setAttr(setAttr(row, 'data-player-id', p.id), 'data-player', p.name), 'data-nationality', p.nationality);
    const name = `<strong>${esc(p.name)}</strong>`;
    const profile = /^\d+$/.test(p.id) ? `<a href="https://www.transfermarkt.com/-/profil/spieler/${p.id}" target="_blank" rel="noopener">${name}</a>` : name;
    row = row.replace(/(<td[^>]*data-label="Játékos"[^>]*>)[\s\S]*?<\/td>/, `$1${profile}<span>${file.startsWith('Romanian') ? '1 különböző látott klub' : '1 látott meccs · 1 látott csapat'}${/^\d+$/.test(p.id) ? ' · ID: ' + p.id : ''}</span></td>`);
    row = row.replace(/(<td[^>]*data-label="Nemzetiség"[^>]*><strong>)[^<]*/, (_, start) => start + esc(p.nationality));
    if (!p.nationality) row = row.replace(/(<td[^>]*data-label="Nemzetiség"[^>]*>)[\s\S]*?<\/td>/, '$1</td>');
    row = setAttr(row, 'data-peak', '0');
    row = setAttr(row, 'data-current-mv', '');
    row = row.replace(/(<td[^>]*data-label="(?:Mostani klub[^"]*|Jelenlegi MV|All-time Peak MV|Peak MV klub)"[^>]*>)[\s\S]*?<\/td>/g, '$1</td>');
    if (p.nationality !== 'Romania' && file.startsWith('Romanian')) row = row.replace(/data-type="romanian"/, p.nationality ? 'data-type="legionary"' : 'data-type=""').replace(/román játékos/g, 'légiós');
  }
  for (const [key, value] of Object.entries({ 'data-club':club, 'data-seen-club':club, 'data-seen-team':club, 'data-competition':m.competition, 'data-season':m.season, 'data-round':m.round, 'data-date':m.date, 'data-year':m.date.slice(0,4), 'data-match-id':m.id, 'data-h2h-home':m.home, 'data-h2h-away':m.away, 'data-seen-mv':'' })) if (row.includes(`${key}="`)) row = setAttr(row, key, value);
  if (!row.includes('data-match-id="')) row = row.replace(/^<tr\b/, `<tr data-match-id="${esc(m.id)}"`);
  row = row.replace(/(<td[^>]*data-label="(?:Látott csapat|Látáskori román csapat|Látáskori klub)"[^>]*>[\s\S]*?<strong>)[^<]*(<\/strong>)/, (_, x, y) => x + esc(club) + y);
  row = row.replace(/(<td[^>]*data-label="(?:Látáskori MV|Látáskor MV)"[^>]*>)[\s\S]*?<\/td>/, '$1</td>');
  const matchCell = `<td class="match-cell" data-label="Látott meccs / eredmény"><a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener"><strong>${esc(m.homeName)} - ${esc(m.awayName)}</strong></a><span class="score">${m.goalsHome}:${m.goalsAway}</span><span>${m.date}</span></td>`;
  assert.match(row, /<td[^>]*data-label="Látott meccs \/ eredmény"/);
  row = row.replace(/<td[^>]*data-label="Látott meccs \/ eredmény"[^>]*>[\s\S]*?<\/td>/, matchCell);
  for (const [label, value] of [['Verseny',m.competition],['Szezon',m.season],['Forduló / fázis / meccsnap',m.round]]) {
    row = row.replace(new RegExp(`(<td[^>]*data-label="${label}"[^>]*>)[\\s\\S]*?</td>`), (_, start) => start + `<strong>${esc(value)}</strong></td>`);
  }
  const search = `${p.id} ${p.name} ${p.nationality} ${club} ${m.competition} ${m.season} ${m.round} ${m.date} ${m.homeName} ${m.awayName}`.toLocaleLowerCase('hu');
  row = setAttr(row, 'data-search', search);
  return row;
}
for (const file of files) {
  const target = path.join(root, file), html = fs.readFileSync(target, 'utf8');
  const tbody = html.match(/(<tbody[^>]*>)([\s\S]*?)(<\/tbody>)/);
  assert.ok(tbody, `Hiányzó tábla: ${file}`);
  const rows = [...tbody[2].matchAll(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(m => m[0]).filter(row => !retiredPlayerIds.has(rowId(row)));
  let inserted = 0;
  for (const a of records) {
    const m = fixtures.get(a.match);
    if (profileAliases[a.player] && rows.some(row => rowId(row) === profileAliases[a.player] && attr(row,'data-match-id') === a.match)) continue;
    const existing = rows.map((row,i) => rowId(row) === a.player && attr(row, 'data-match-id') === a.match ? i : -1).filter(i => i >= 0);
    if (existing.length) {
      for (const i of existing) rows[i] = clone(rows[i], a, file, false);
      continue;
    }
    let templates = rows.filter(row => rowId(row) === a.player);
    if (file.startsWith('Euro-')) templates = [...new Map(templates.map(row => [attr(row, 'data-tournament'), row])).values()];
    else templates = templates.slice(0, 1);
    const fresh = !templates.length;
    if (fresh && (file.startsWith('Romanian') || file.startsWith('All Players'))) templates = [rows.find(row => rowId(row) === '806193')];
    for (const template of templates) {
      const cloned = clone(template, a, file, fresh);
      const matching = rows.map((row,i) => [row,i]).filter(([row]) => rowId(row) === a.player);
      const later = matching.find(([row]) => attr(row, 'data-date') > m.date);
      const at = later?.[1] ?? (matching.length ? matching.at(-1)[1] + 1 : rows.length);
      rows.splice(at, 0, cloned); inserted++;
    }
  }
  // Player-level counters on old and newly added rows must stay synchronized.
  const additions = new Map(records.map(a => [a.player, data.appearances.filter(x => x.player === a.player).length]));
  const teams = new Map(records.map(a => [a.player, new Set(data.appearances.filter(x => x.player === a.player).map(x => x.team)).size]));
  for (let i = 0; i < rows.length; i++) {
    const id = rowId(rows[i]); if (!additions.has(id)) continue;
    rows[i] = setAttr(rows[i], 'data-appearance-count', additions.get(id));
    rows[i] = setAttr(rows[i], 'data-team-count', teams.get(id));
    if (file.startsWith('All Players')) rows[i] = rows[i].replace(/\d+ látott meccs/g, `${additions.get(id)} látott meccs`).replace(/\d+ látott csapat/g, `${teams.get(id)} látott csapat`);
    if (file.startsWith('Romanian')) {
      if (['489347','1494872'].includes(id) && allProfiles.has(id)) rows[i] = syncProfile(rows[i], allProfiles.get(id));
      const romanianTeams = new Set(rows.filter(row => rowId(row) === id).map(row => attr(row,'data-club') || attr(row,'data-seen-team')));
      rows[i] = setAttr(rows[i], 'data-team-count', romanianTeams.size).replace(/\d+ különböző látott klub/g, `${romanianTeams.size} különböző látott klub`);
    }
  }
  writeGenerated(target, sortRowsByPeak(html.replace(tbody[0], tbody[1] + '\n' + rows.join('\n') + '\n' + tbody[3])));
  console.log(`${file}: +${inserted} sor`);
}
const order = new Map(data.matches.map((m,i) => [m.id,i]));
data.appearances.sort((a,b) => order.get(a.match) - order.get(b.match) || Number(a.player) - Number(b.player));
data.players.sort((a,b) => Number(a.id) - Number(b.id));
fs.writeFileSync(dataFile, JSON.stringify(data, null, 2) + '\n');
console.log(`Ellenőrzött új pályára lépések: ${records.length}`);
