import fs from 'node:fs';
import assert from 'node:assert/strict';
import '../tmgh-statistics-core.js';
import { normalizeFilterOptionOrder } from './normalize-filter-options.mjs';
const data = JSON.parse(fs.readFileSync(new URL('./seen-statistics.json', import.meta.url), 'utf8'));
const { aggregate } = globalThis.TMGHStatistics;
for (const mode of ['players', 'teams']) {
  const seasonFrom = '2023/24', seasonTo = '2026/27';
  const matching = new Set(['2023/24', '2024/25', '2025', '2025/26', '2026', '2026/27']);
  const expected = aggregate({ ...data, matches: data.matches.filter(m => matching.has(m.season)) }, mode);
  assert.deepEqual(aggregate(data, mode, { seasonFrom, seasonTo }), expected);
  assert.deepEqual(aggregate(data, mode, { seasonFrom: '2025/26', seasonTo: '2025/26' }),
    aggregate(data, mode, { season: '2025/26' }));
  assert.deepEqual(aggregate(data, mode, { seasonFrom: '2026/27' }),
    aggregate({ ...data, matches: data.matches.filter(m => m.season === '2026/27') }, mode));
  const seasons = ['2022/23', '2025/26'];
  assert.deepEqual(aggregate(data, mode, { seasons }),
    aggregate({ ...data, matches: data.matches.filter(m => seasons.includes(m.season)) }, mode));
}
const players = aggregate(data, 'players', { sort: 'apps' }), teams = aggregate(data, 'teams');
const hatTricks = (dataset, filters = {}) => aggregate(dataset, 'players', { sort: 'hatTricks', ...filters });
assert.deepEqual(hatTricks(data).map(p => p.name).sort(), ['Isak Dahlqvist', 'Jovo Lukić', 'Lukas Pall']);
assert.deepEqual(hatTricks(data, { match: '4973733' }).map(p => p.hatTrickMatches), [[{ id: '4973733', goals: 3 }]]);
assert.deepEqual(hatTricks(data, { match: '4921829' }), []);
const derbyFixture = {
  ...data, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
  appearances: [
    { player: 'a', match: '4973733', team: '1293', goals: 4, ownGoals: 1, penaltyGoals: 1, known: true },
    { player: 'a', match: '4649129', team: '6429', goals: 3, known: true },
    { player: 'b', match: '4973733', team: '7769', goals: 2, ownGoals: 1, known: true },
    { player: 'b', match: '4649129', team: '6429', goals: 1, known: true },
  ],
};
assert.deepEqual(hatTricks(derbyFixture).map(p => [p.id, p.hatTricks]), [['a', 2]]);
assert.deepEqual(hatTricks(derbyFixture, { team: '1293' })[0].hatTrickMatches, [{ id: '4973733', goals: 4 }]);
for (const mode of ['players', 'teams']) {
  const h2h = { h2hA: '7769', h2hB: '6429', sort: 'apps' };
  const forward = aggregate(data, mode, h2h);
  assert.ok(forward.length > 0);
  assert.deepEqual(aggregate(data, mode, { ...h2h, h2hA: '6429', h2hB: '7769' }), forward, 'H2H: a hazai–vendég sorrend nem számít');
  assert.deepEqual(aggregate(data, mode, { ...h2h, h2hB: '7769' }), [], 'H2H: két különböző csapat szükséges');
  assert.deepEqual(aggregate(data, mode, { ...h2h, match: '4914525' }), [], 'H2H és meccsszűrő metszete');
  assert.ok(aggregate(data, mode, { ...h2h, season: '2026/27' }).every(r => r.apps <= forward.find(p => p.id === r.id).apps));
}
assert.equal(players.length, 1237);
assert.equal(data.matches.length, 106);
assert.equal(data.appearances.length, 3166);
const derbi = aggregate(data, 'players', { match:'4914697', sort:'apps' });
assert.equal(derbi.length, 29);
assert.equal(derbi.reduce((n,p)=>n+p.goals,0),2);
assert.equal(derbi.reduce((n,p)=>n+p.yellow,0),4);
assert.equal(derbi.find(p=>p.id==='138850').penalties,1);
assert.equal(derbi.find(p=>p.id==='685795').assists,1);
assert.equal(teams.length, 56);
assert.deepEqual(aggregate(data, 'teams', { match: '4597909' }), []);
assert.equal(aggregate(data, 'players', { match: '4597909', sort: 'apps' }).length, 31);
const stadData = JSON.parse(fs.readFileSync(new URL('../Team Statistics.html', import.meta.url), 'utf8').match(/<script type="application\/json" id="statistics-data">([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(aggregate(stadData, 'teams', { match: 'local-2026-12-01-spartac-u-cluj', stadium:'cluj arena' }).map(r => [r.id,r.apps,r.goals]), [['6429',1,9],['60790',1,0]]);
assert.deepEqual(aggregate(stadData, 'teams', { match: 'local-2026-12-01-spartac-u-cluj', stadium:'parken' }), []);
const cupId = 'local-2026-12-01-spartac-u-cluj';
const cup = aggregate(data, 'players', { match: cupId, sort: 'apps' });
assert.equal(cup.length, 31);
assert.equal(cup.reduce((n, p) => n + p.goals, 0), 9);
assert.equal(cup.reduce((n, p) => n + p.assists, 0), 6);
assert.equal(cup.find(p => p.id === '1028313').assists, 2);
assert.deepEqual(cup.filter(p => p.yellow).map(p => p.id).sort(), ['1040558', '1202425']);
assert.equal(data.matches.filter(m => m.id === cupId || m.id === '5146590').length, 1);
assert.equal(data.matches.find(m => m.id === cupId).tmMatchId, '5146590');
assert.equal(data.matches.find(m => m.id === cupId).attendance, 400);
assert.deepEqual(hatTricks(data, { match: cupId }).map(p => p.hatTrickMatches), [[{ id: cupId, goals: 3 }]]);
assert.ok(data.appearances.filter(a => a.match === cupId).every(a => a.minutes === null));
const sepsiToday = aggregate(data, 'players', { match: 'local-2026-11-27-u-cluj-sepsi', sort: 'apps' });
assert.equal(sepsiToday.length, 31);
assert.ok(sepsiToday.some(p => p.id === '396320'));
const local = data.matches.filter(m => m.id.startsWith('local-'));
assert.equal(local.length, 7);
assert.equal(new Set(local.map(m => m.id)).size, 7);
assert.ok(local.every(m => /Matchday \d+|Second leg/.test(m.round)));
assert.equal(local.find(m => m.id === 'local-2026-11-27-u-cluj-sepsi').attendance, 3082);
for (const m of local) {
  const coverage = data.coverage.find(c => c.match === m.id);
  assert.deepEqual([coverage.homeGoals, coverage.awayGoals], [m.goalsHome, m.goalsAway], m.id);
}
assert.deepEqual(data.coverage.find(c => c.match === 'local-2026-05-01-sanatatea-poli').substitutes, [4,3]);
assert.deepEqual(data.coverage.find(c => c.match === 'local-2025-04-18-gheorgheni-ciucas').scorers, [6,0]);
const ciucasLineup = data.coverage.find(c => c.match === 'local-2025-04-18-gheorgheni-ciucas');
assert.equal(ciucasLineup.players, 16);
assert.deepEqual(ciucasLineup.starters, [11,null]);
assert.deepEqual(ciucasLineup.substitutes, [5,null]);
assert.equal(sepsiToday.find(p => p.id === '806193').goals, 1);
assert.equal(sepsiToday.find(p => p.id === '823719').assists, 1);
assert.deepEqual(aggregate(data, 'teams', { match: 'local-2025-04-18-gheorgheni-ciucas', team: '113127' }).map(t => [t.goals, t.goalsAgainst]), [[9, 0]]);
const derby = aggregate(data, 'players', { match: '4921829', sort: 'apps' });
assert.equal(derby.length, 31);
assert.equal(derby.find(p => p.id === '805054').goals, 1);
assert.equal(derby.reduce((n, p) => n + p.yellow, 0), 4);
assert.deepEqual(aggregate(data, 'teams', { h2hA: '190', h2hB: '206' }), aggregate(data, 'teams', { match: '4921829' }));
assert.equal(players.reduce((n, r) => n + r.apps, 0), data.appearances.length);
const teamMatches = data.matches.filter(m => !globalThis.TMGHStatistics.isYouthInternational(m));
assert.equal(teams.reduce((n, r) => n + r.apps, 0), 2 * teamMatches.length);
assert.equal(teams.reduce((n, r) => n + r.goals, 0), teamMatches.reduce((n, m) => n + m.goalsHome + m.goalsAway, 0));
assert.equal(teams.reduce((n, r) => n + r.goals, 0), teams.reduce((n, r) => n + r.goalsAgainst, 0));
assert.equal(teams.reduce((n, r) => n + r.difference, 0), 0);
const teamPenaltyColumns = ['awarded', 'penaltyGoals', 'penaltyMisses', 'penaltiesAgainst', 'penaltyGoalsAgainst', 'penaltyMissesAgainst'];
for (const [own, against] of [['awarded', 'penaltiesAgainst'], ['penaltyGoals', 'penaltyGoalsAgainst'], ['penaltyMisses', 'penaltyMissesAgainst']]) {
  assert.equal(teams.reduce((n, r) => n + r[own], 0), teams.reduce((n, r) => n + r[against], 0), `Büntetők két nézőpontja: ${own}`);
}
for (const key of teamPenaltyColumns) for (const direction of ['asc', 'desc']) {
  const rows = aggregate(data, 'teams', { sort: key, direction, season: '2025/26' });
  assert.ok(rows.every((r, i) => Number.isFinite(r[key]) && r[key] >= 0 && (!i || (direction === 'desc' ? rows[i - 1][key] >= r[key] : rows[i - 1][key] <= r[key]))), `Büntetőrendezés: ${key}/${direction}`);
}
for (const match of teamMatches) {
  const home = aggregate(data, 'teams', { match: match.id, team: match.home })[0];
  const away = aggregate(data, 'teams', { match: match.id, team: match.away })[0];
  assert.deepEqual([home.awarded, home.penaltyGoals, home.penaltyMisses], [away.penaltiesAgainst, away.penaltyGoalsAgainst, away.penaltyMissesAgainst], `Hazai büntetők: ${match.id}`);
  assert.deepEqual([away.awarded, away.penaltyGoals, away.penaltyMisses], [home.penaltiesAgainst, home.penaltyGoalsAgainst, home.penaltyMissesAgainst], `Vendég büntetők: ${match.id}`);
}
const cfrDerby = aggregate(data, 'teams', { match: '4914561', team: '7769' })[0];
assert.deepEqual([cfrDerby.penaltiesAgainst, cfrDerby.penaltyGoalsAgainst, cfrDerby.penaltyMissesAgainst], [1, 1, 0]);
const sepsiOlimpija = aggregate(data, 'teams', { match: '3872557', team: '4772' })[0];
assert.deepEqual([sepsiOlimpija.penaltiesAgainst, sepsiOlimpija.penaltyGoalsAgainst, sepsiOlimpija.penaltyMissesAgainst], [2, 0, 2]);
for (const row of aggregate(data, 'teams', { match: '4649052' })) assert.deepEqual(teamPenaltyColumns.map(k => row[k]), [1, 0, 1, 1, 0, 1]);
// Distinguish an unrecorded outcome from a miss; bench-card records cannot
// create attempts, outcomes, or false gaps in penalty coverage.
const fixture = {
  players: [], teams: { home: 'Hazai', away: 'Vendég' },
  matches: [{ id: 'test', home: 'home', away: 'away', goalsHome: 2, goalsAway: 0 }],
  coverage: [{ match: 'test', complete: true }],
  appearances: [
    { match: 'test', team: 'home', penaltiesWon: 4, penalties: 3, penaltyGoals: 2 },
    { match: 'test', team: 'away', penaltiesWon: null, penalties: 0, penaltyGoals: 0 },
  ],
  benchCards: [{ match: 'test', team: 'home', yellow: 1, penalties: null, penaltyGoals: null }],
};
let fixtureHome = aggregate(fixture, 'teams', { team: 'home' })[0];
assert.deepEqual([fixtureHome.awarded, fixtureHome.penaltyGoals, fixtureHome.penaltyMisses, fixtureHome.unknown], [4, 2, 1, 0]);
fixture.appearances[0].penaltyGoals = null;
fixtureHome = aggregate(fixture, 'teams', { team: 'home' })[0];
assert.equal(fixtureHome.penaltyMisses, 0, 'Ismeretlen kimenetel nem kihagyás');
assert.equal(fixtureHome.unknown, 1);
assert.equal(aggregate(fixture, 'teams', { team: 'away' })[0].penaltyMissesAgainst, 0);
fixture.appearances[0].penalties = null;
fixture.appearances[0].penaltiesWon = null;
fixture.appearances[0].penaltyGoals = 1;
fixtureHome = aggregate(fixture, 'teams', { team: 'home' })[0];
assert.deepEqual([fixtureHome.awarded, fixtureHome.penaltyGoals, fixtureHome.penaltyMisses, fixtureHome.unknown], [1, 1, 0, 1]);
const zeros = aggregate(data, 'players', { direction: 'asc' });
assert.equal(zeros[0].goals, 1);
assert.ok(zeros.every(r => r.goals > 0));
for (const key of ['goals', 'apps', 'assists', 'yellow', 'red', 'penaltyGoals', 'penalties', 'penaltiesWon']) for (const direction of ['asc', 'desc']) {
  const rows = aggregate(data, 'players', { sort: key, direction });
  assert.ok(rows.every(r => r[key] > 0), `Nullás játékos: ${key}/${direction}`);
  assert.ok(rows.every((r, i) => !i || (direction === 'desc' ? rows[i - 1][key] >= r[key] : rows[i - 1][key] <= r[key])));
}
const game = { match: '4914525', sort: 'apps' };
const cupGame = { match: '5059965', sort: 'apps' };
const cupPlayers = aggregate(data, 'players', cupGame);
assert.equal(cupPlayers.length, 32);
assert.equal(cupPlayers.find(p => p.id === '457738').goals, 2);
assert.equal(cupPlayers.find(p => p.id === '457738').penaltyGoals, 1);
assert.equal(cupPlayers.find(p => p.id === '685795').goals, 1);
assert.equal(cupPlayers.find(p => p.id === '123671').goals, 1);
assert.equal(cupPlayers.find(p => p.id === '123671').penaltyGoals, 1);
assert.equal(cupPlayers.reduce((n, p) => n + p.yellow, 0), 2);
assert.equal(cupPlayers.reduce((n, p) => n + p.red, 0), 0);
assert.ok(data.coverage.find(c => c.match === cupGame.match).complete);
for (const id of ['7769', '6429']) {
  const team = aggregate(data, 'teams', { ...cupGame, team: id })[0];
  assert.equal(aggregate(data, 'players', { ...cupGame, team: id }).length, 16);
  assert.deepEqual([team.awarded, team.penaltyGoals, team.penaltiesAgainst, team.penaltyGoalsAgainst], [1, 1, 1, 1]);
}
const dinamoGame = { match: '4914732', sort: 'apps' };
const dinamoPlayers = aggregate(data, 'players', dinamoGame);
assert.equal(dinamoPlayers.length, 31);
assert.equal(dinamoPlayers.reduce((n, r) => n + r.goals, 0), 4);
assert.equal(dinamoPlayers.reduce((n, r) => n + r.assists, 0), 4);
for (const id of ['435712', '716054', '575219', '942790']) assert.equal(dinamoPlayers.find(r => r.id === id).goals, 1);
for (const id of ['82657', '531599', '501062', '938160']) assert.equal(dinamoPlayers.find(r => r.id === id).assists, 1);
assert.equal(aggregate(data, 'players', { ...dinamoGame, sort: 'goals' }).length, 4);
assert.equal(aggregate(data, 'players', { ...dinamoGame, sort: 'red' }).length, 0);
assert.equal(aggregate(data, 'players', { ...dinamoGame, sort: 'penaltyGoals' }).length, 0);
for (const id of ['7769', '312']) {
  const t = aggregate(data, 'teams', { ...dinamoGame, team: id })[0];
  assert.deepEqual([t.goals, t.goalsAgainst, t.draws, t.yellow, t.red], [2, 2, 1, 4, 0]);
  assert.ok(teamPenaltyColumns.every(k => t[k] === 0));
}
assert.equal(aggregate(data, 'players', { ...dinamoGame, team: '7769' }).length, 15);
assert.equal(aggregate(data, 'players', { ...dinamoGame, team: '312' }).length, 16);
assert.ok(data.coverage.find(c => c.match === dinamoGame.match).complete);
assert.ok(!dinamoPlayers.some(p => p.id === '1475137'), 'Fel nem használt cserekapus nem látott játékos');
const argesGame = { match: '4914606', sort: 'apps' };
const argesPlayers = aggregate(data, 'players', argesGame);
assert.equal(argesPlayers.length, 31);
assert.equal(argesPlayers.reduce((n, r) => n + r.goals, 0), 3, 'Az öngól nem saját játékosgól');
assert.equal(argesPlayers.find(r => r.id === '603327').goals, 0);
assert.equal(argesPlayers.find(r => r.id === '535958').penaltyGoals, 1);
assert.equal(argesPlayers.find(r => r.id === '798972').assists, 1);
assert.equal(argesPlayers.find(r => r.id === '1038445').assists, 1);
assert.equal(data.appearances.find(a => a.match === argesGame.match && a.player === '603327').ownGoals, 1);
assert.equal(aggregate(data, 'players', { ...argesGame, sort: 'goals' }).length, 3);
for (const id of ['6429', '41278']) {
  const t = aggregate(data, 'teams', { ...argesGame, team: id })[0];
  assert.deepEqual([t.goals, t.goalsAgainst, t.draws], [2, 2, 1]);
  assert.equal(t.yellow, id === '6429' ? 3 : 4);
}
assert.equal(aggregate(data, 'teams', { ...argesGame, team: '6429' })[0].penaltyGoalsAgainst, 1);
const newPlayers = aggregate(data, 'players', game), newTeams = aggregate(data, 'teams', game);
assert.equal(newPlayers.length, 30);
assert.equal(newPlayers.reduce((n, r) => n + r.goals, 0), 7);
assert.equal(newPlayers.find(r => r.id === '464195').goals, 2);
assert.equal(newPlayers.find(r => r.id === '429551').assists, 3);
assert.equal(newTeams.find(r => r.id === '6429').goals, 3);
assert.equal(newTeams.find(r => r.id === '6429').goalsAgainst, 4);
assert.equal(newTeams.find(r => r.id === '455').wins, 1);
assert.equal(newTeams.reduce((n, r) => n + r.yellow, 0), 8);
assert.equal(aggregate(data, 'players', { ...game, team: '6429' }).length, 15);
assert.equal(aggregate(data, 'players', { ...game, team: '455' }).length, 15);
assert.equal(aggregate(data, 'players', { ...game, query: 'morutan' })[0].assists, 3);
assert.equal(aggregate(data, 'players', { ...game, season: '2025/26' }).length, 0);
assert.equal(aggregate(data, 'players', { ...game, minApps: 2 }).length, 0);
for (const id of ['4897219', '4568309']) {
  const m = data.matches.find(m => m.id === id);
  const ts = aggregate(data, 'teams', { match: id });
  assert.equal(ts.reduce((n, r) => n + r.goals, 0), m.goalsHome + m.goalsAway);
  assert.equal(ts.reduce((n, r) => n + r.penaltyGoals, 0), 0, 'Párbaj nem 11-es gól');
  assert.ok(ts.every(r => teamPenaltyColumns.every(k => r[k] === 0)), 'Párbaj nem ítélt, értékesített vagy kihagyott meccsbüntető');
  assert.ok(ts.every(t => t.draws === 1));
}
assert.ok(!data.appearances.some(a => a.player === '457738' && a.match === '4843516'), 'Lukic itt csak cserepadon ült');
assert.equal(data.appearances.find(a => a.player === '863574' && a.match === '4979913').goals, 1);
assert.equal(data.coverage.filter(c => !c.complete).length, 8);
const siafa = players.find(p => /siafa/i.test(p.name));
assert.ok(siafa.apps >= 2);
assert.equal(aggregate(data, 'players', { match: '4914525', sort: 'goals' }).length, 6);
assert.equal(aggregate(data, 'players', { match: '4914525', sort: 'red' }).length, 0);
assert.equal(aggregate(data, 'players', { match: '4914525', sort: 'penaltyGoals' }).length, 0);
assert.equal(aggregate(data, 'players', { match: '4914525', sort: 'assists', direction: 'asc' }).length, 3);
for (const file of ['Player Statistics.html', 'Team Statistics.html']) {
  const html = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  assert.ok(normalizeFilterOptionOrder(html) === html, `${file}: eltérő szűrősorrend`);
  assert.match(html, /<option value="desc">Csökkenő ↓<\/option><option value="asc">Növekvő ↑<\/option>/);
  assert.equal([...html.matchAll(/data-page-size/g)].length, 2);
  assert.equal([...html.matchAll(/class="selected-metric"/g)].length, 50, `${file}: statikus számkiemelés`);
  assert.equal([...html.matchAll(/class="rank"/g)].length, 50, `${file}: statikus sorszámformázás`);
  const columns = JSON.parse(html.match(/id="statistics-columns">([^<]+)<\/script>/)[1]);
  if (file === 'Team Statistics.html') {
    assert.deepEqual(columns.slice(7, 11).map(([key]) => key), ['awarded', 'penaltyGoals', 'penaltiesAgainst', 'penaltyGoalsAgainst']);
    for (const key of ['penaltyMisses', 'penaltyMissesAgainst']) {
      assert.ok(!columns.some(([column]) => column === key));
      assert.ok(!html.includes(`data-metric="${key}"`), `${key}: nincs statikus oszlop`);
      assert.ok(html.includes(`<option value="${key}">`), `${key}: rendezés megmarad`);
    }
    assert.ok(!columns.some(([key]) => key === 'penalties'));
    assert.ok(!html.includes('<option value="penalties">'));
    for (const [key, label] of columns) assert.ok(key === 'name' || html.includes(`<option value="${key}">${label}</option>`));
  } else assert.ok(columns.some(([key]) => key === 'penalties'), 'Játékosok elvégzésszáma megmarad');
}
console.log('OK: teljes pool, nullás statok kizárása, újraszámoló szűrők, összes rendezés, új meccs, lapok, párbajok, hiányos forrás és Siafa ismételt látása.');
