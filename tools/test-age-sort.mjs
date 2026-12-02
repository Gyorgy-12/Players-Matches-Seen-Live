import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = name => fs.readFileSync(new URL(name, root), 'utf8');
const labels = ['Látáskori életkor', 'Jelenlegi életkor', 'Életkor a Peak MV-nél'];
function element(textContent = '') {
  const handlers = {};
  return {
    textContent, handlers, append() {}, before() {}, add() {},
    setAttribute() {}, removeAttribute() {}, replaceChildren(child) { this.child = child; },
    addEventListener(event, callback) { handlers[event] = callback; }
  };
}
for (const name of ['All Players', 'TOP 5 players', 'Capped Players', 'Euro-WC Players', 'Romanian Club-National Players']) {
  const html = read(name + ' Seen Live.html');
  const rows = [...html.matchAll(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(([row]) => ({
    querySelector(selector) {
      const label = selector.match(/"([^"]+)"/)[1];
      const cell = row.match(new RegExp(`<td data-label="${label}"[^>]*>([^]*?)<\\/td>`));
      return cell ? { textContent: cell[1].replace(/<[^>]+>/g, '') } : null;
    }
  }));
  const paginated = html.includes('data-tmgh-pager');
  if (paginated) assert.match(html, /addEventListener\('tmgh-age-sort', \(\) => \{ currentPage = 1; renderPage\(\);/);
  const headers = labels.map(label => element(label));
  const body = { rows, append(...ordered) { this.sorted = ordered; } };
  const table = { tBodies: [body], closest: () => element() };
  headers.forEach(header => header.closest = () => table);
  const listeners = [];
  const window = {};
  let events = 0;
  const document = {
    readyState: 'loading', addEventListener: (_, listener) => listeners.push(listener),
    querySelectorAll: () => headers, querySelector: () => paginated ? {} : null,
    createElement: () => element(), getElementById: () => null,
    dispatchEvent: event => { assert.equal(event.type, 'tmgh-age-sort'); events++; }
  };
  vm.runInNewContext(read('tmgh-unified.js'), { document, window, Option: function () {}, Event });
  listeners.at(-1)();
  for (const [index, label] of labels.entries()) {
    const ages = row => Number.parseInt(row.querySelector(`td[data-label="${label}"]`)?.textContent);
    for (const direction of [1, -1]) {
      headers[index].child.handlers.click();
      const ordered = paginated ? window.TMGHAgeSort.order(rows) : body.sorted;
      assert.equal(ordered.length, rows.length);
      assert.equal(new Set(ordered).size, rows.length);
      const actual = Array.from(ordered, ages);
      const expected = actual.filter(Number.isFinite).sort((a, b) => direction * (a - b));
      assert.deepEqual(actual.slice(0, expected.length), expected);
      assert.ok(actual.slice(expected.length).every(Number.isNaN));
    }
  }
  if (paginated) assert.equal(events, 6);
  console.log('OK:', name, '– mindhárom életkor, mindkét irány, hiányzók a végén');
}
