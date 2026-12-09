import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tiles, neighbours, revealedSet, layout, mapJson, fixtureJson } from './gen-map.js';

const here = dirname(fileURLToPath(import.meta.url));
const T = tiles();

test('127 tiles with unique ids 0..126', () => {
  assert.equal(T.length, 127);
  assert.deepEqual(T.map((t) => t.id), [...Array(127).keys()]);
});

test('tile 0 is camp at (0,0)', () => {
  assert.deepEqual([T[0].q, T[0].r, T[0].biome, T[0].ring], [0, 0, 'camp', 0]);
});

test('ring 1 holds marsh, forest and ridge', () => {
  const b = new Set(T.filter((t) => t.ring === 1).map((t) => t.biome));
  for (const x of ['marsh', 'forest', 'ridge']) assert.ok(b.has(x), x);
});

test('each land biome has at least 28 tiles', () => {
  for (const x of ['marsh', 'forest', 'ridge']) {
    assert.ok(T.filter((t) => t.biome === x).length >= 28, x);
  }
});

test('sea only on rings >= 5 and q < 0, 8..14 tiles', () => {
  const sea = T.filter((t) => t.biome === 'sea');
  assert.ok(sea.length >= 8 && sea.length <= 14, String(sea.length));
  for (const t of sea) assert.ok(t.ring >= 5 && t.q < 0, `tile ${t.id}`);
});

test('every non-sea tile reachable from 0 via non-sea neighbours', () => {
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    for (const n of neighbours(stack.pop())) {
      if (T[n].biome !== 'sea' && !seen.has(n)) { seen.add(n); stack.push(n); }
    }
  }
  assert.equal(seen.size, T.filter((t) => t.biome !== 'sea').length);
});

test('neighbours symmetric and only existing ids', () => {
  for (const t of T) {
    for (const n of neighbours(t.id)) {
      assert.ok(Number.isInteger(n) && n >= 0 && n <= 126);
      assert.ok(neighbours(n).includes(t.id));
    }
  }
  assert.equal(neighbours(0).length, 6);
});

test('ids ordered by ring then clockwise angle from east (screen coords)', () => {
  const L = layout();
  const ang = (t) => {
    const x = Math.sqrt(3) * (t.q + t.r / 2);
    const y = 1.5 * t.r;
    return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
  };
  for (let i = 1; i < T.length; i++) {
    assert.ok(T[i].ring >= T[i - 1].ring);
    if (T[i].ring === T[i - 1].ring) assert.ok(ang(T[i]) > ang(T[i - 1]));
  }
  assert.equal(L.size, 1024);
});

test('generator output is byte-identical on two runs', () => {
  assert.equal(mapJson(), mapJson());
  assert.equal(fixtureJson(), fixtureJson());
  assert.ok(mapJson().endsWith('}\n'));
});

test('all hex polygons fit inside the margin; centres in [24,1000]', () => {
  const L = layout();
  assert.deepEqual(L.origin, [512, 512]);
  for (const t of T) {
    const x = L.origin[0] + L.hexPx * Math.sqrt(3) * (t.q + t.r / 2);
    const y = L.origin[1] + L.hexPx * 1.5 * t.r;
    assert.ok(x >= 24 && x <= 1000 && y >= 24 && y <= 1000);
    assert.ok(x - (Math.sqrt(3) / 2) * L.hexPx >= 24 - 1e-6);
    assert.ok(x + (Math.sqrt(3) / 2) * L.hexPx <= 1000 + 1e-6);
    assert.ok(y - L.hexPx >= 24 - 1e-6 && y + L.hexPx <= 1000 + 1e-6);
  }
});

test('committed files match the generator and fixture matches revealedSet()', () => {
  const committed = readFileSync(join(here, '..', 'mistcoast.v1.json'), 'utf8');
  assert.equal(committed, mapJson());
  const raw = readFileSync(join(here, '..', 'fixtures', 'revealed.v1.json'), 'utf8');
  assert.equal(raw, fixtureJson());
  const cases = JSON.parse(raw);
  assert.equal(cases.length, 6);
  for (const c of cases) assert.deepEqual([...revealedSet(c.finds)].sort((a, b) => a - b), c.revealed);
});

test('revealedSet always holds 0 and ring 1', () => {
  const s = revealedSet([]);
  assert.equal(s.size, 7);
  assert.ok(s.has(0));
});
