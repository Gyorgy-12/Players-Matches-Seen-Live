import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeGenerated } from './write-generated.mjs';
import { normalizeMissingCells } from './missing-data-display.mjs';
import assert from 'node:assert/strict';

const romanian = 'Romanian Club-National Players Seen Live.html';
const verified = {
  'local-angelo-crisan': 'https://www.footmercato.net/joueur/angelo-paul-crisan/',
  'local-calin-fazekas': 'https://top-kladionice.rs/persons/calin-fazekas-2556704',
  'local-catalin-gogor': 'https://www.transfermarkt.de/catalin-gogor/profil/spieler/897417',
  'local-luca-iordache': 'https://www.transfermarkt.com/luca-iordache/profil/spieler/1494983',
  'local-milchis-sanatatea': 'https://www.sofascore.com/ro/football/player/david-milchis/1162819',
  'local-raul-haiduc': 'https://www.lequipe.fr/fiche/raul-bogdan-haiduc/174784',
  'local-robert-csala': 'https://www.transfermarkt.com/robert-csala/profil/spieler/703747',
  // Follow the primary citizenship ordering on the Transfermarkt profile.
  'local-tobias-horn': 'https://www.transfermarkt.de/tobias-horn/profil/spieler/1030701',
  'local-vlad-farcasan': 'https://www.soccerpunter.com/player/37712591/Vlad-Cristian-Farcasan',
  'local-tamas-moldovan': 'https://www.livesoccertv.com/it/player/t-moldovan/309883/',
  'local-zsombor-peter': 'https://www.transfermarkt.co.uk/vsk-gheorgheni/startseite/verein/113127',
};
const root = new URL('../', import.meta.url);
const target = name => fileURLToPath(new URL(name, root));
assert.equal(normalizeMissingCells('<td data-label="X"><strong></strong></td><td data-label="Y">0</td>'),
  '<td data-label="X">—</td><td data-label="Y">0</td>');
for (const name of fs.readdirSync(target('.')).filter(name => name.endsWith('.html'))) {
  const file = target(name);
  const before = fs.readFileSync(file, 'utf8');
  const after = before.replace(/(<tr\b[^>]*>)([\s\S]*?<\/tr>)/g, (row, open, rest) => {
    const id = open.match(/data-player-id="([^"]+)"/)?.[1];
    if (!Object.hasOwn(verified, id) || !open.includes('data-nationality=""')) return row;
    open = open.replace('data-nationality=""', 'data-nationality="Romania"')
      .replace(/data-search="([^"]*)"/, 'data-search="$1 romania"');
    if (name === romanian) open = open.replace(/data-type="[^"]*"/, 'data-type="romanian"');
    return open + rest.replace(/<td data-label="Nemzetiség"[^>]*>[\s\S]*?<\/td>/,
      `<td data-label="Nemzetiség" data-source-url="${verified[id]}"><strong>Romania</strong>${name === romanian ? '<span>román játékos</span>' : ''}</td>`);
  });
  if (normalizeMissingCells(after) !== before) writeGenerated(file, after);
}
const statistics = target('tools/seen-statistics.json');
const data = JSON.parse(fs.readFileSync(statistics, 'utf8'));
for (const player of data.players) {
  if (Object.hasOwn(verified, player.id) && !player.nationality) player.nationality = 'Romania';
}
writeGenerated(statistics, JSON.stringify(data, null, 2) + '\n');
