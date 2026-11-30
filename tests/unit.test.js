// Unit tests for core.js and every fact in data/. Run: node tests/unit.test.js (no dependencies).
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const core = require('../core.js');

const ROOT = path.join(__dirname, '..');
const MAKERS_DIR = path.join(ROOT, 'data', 'makers');
const TODAY = new Date().toISOString().slice(0, 10);
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

function loadMakers() {
  return fs.readdirSync(MAKERS_DIR).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const text = fs.readFileSync(path.join(MAKERS_DIR, f), 'utf8');
    let maker;
    try { maker = JSON.parse(text); } catch (e) { throw new Error(f + ' is not valid JSON: ' + e.message); }
    return { file: f, maker };
  });
}
const makers = () => loadMakers().map((x) => x.maker);

// A maker that follows every rule, for testing the checker on one broken thing at a time.
function good() {
  return {
    id: 'acme', name: 'Acme', makes: ['gadgets'], names: ['Acme', 'Acme Home'], sites: ['acme.example'],
    promise: { says: 'Security updates for at least five years from launch.', years: 5, from: 'launch',
      sources: [{ url: 'https://www.acme.example/updates', title: 'Acme: updates', quote: 'at least five years', checked: '2026-11-30' }] },
    events: [
      { id: 'cloud', kind: 'off', what: 'The Acme cloud', date: '2026-01-31', stops: 'part',
        left: 'The buttons still work.', sources: [{ url: 'https://acme.example/cloud', title: 'Acme: cloud', quote: 'The cloud closes', checked: '2026-11-30' }] },
      { id: 'local', kind: 'kept', what: 'Local control', date: '2026-01', how: 'Acme published its local app.',
        sources: [{ url: 'https://acme.example/cloud', title: 'Acme: cloud', find: 'local app', checked: '2026-11-30' }] }
    ]
  };
}
const problemsOf = (m) => core.problems(m, '2026-11-30');
function refuses(change, words) {
  const m = good();
  change(m);
  const found = core.allProblems([m], '2026-11-30');
  assert.ok(found.some((p) => p.includes(words)), 'expected a problem with "' + words + '", got: ' + JSON.stringify(found));
}

// ------------------------------------------------------------------ the facts themselves

test('every maker follows the rules', () => {
  const found = core.allProblems(makers(), TODAY);
  assert.deepStrictEqual(found, [], '\n  ' + found.join('\n  '));
});

test('each file is named after its maker', () => {
  loadMakers().forEach(({ file, maker }) => assert.strictEqual(file, maker.id + '.json'));
});

test('every source link works as a link (no spaces, nothing after a quote mark)', () => {
  makers().forEach((m) => core.facts(m).forEach((f) => (f.sources || []).forEach((s) => {
    assert.ok(/^https:\/\/[^\s"'<>]+$/.test(s.url), m.id + ' ' + s.url);
  })));
});

// ------------------------------------------------------------------ the checker turns away bad facts

test('the example maker passes, so each refusal below is about one thing', () => {
  assert.deepStrictEqual(core.allProblems([good()], '2026-11-30'), []);
});

test('a fact with no source is refused', () => {
  refuses((m) => { m.events[0].sources = []; }, 'needs at least one source');
  refuses((m) => { delete m.promise.sources; }, 'needs at least one source');
});

test('a source on someone else\'s site is refused, even one that looks close', () => {
  refuses((m) => { m.events[0].sources[0].url = 'https://techcrunch.com/acme'; }, 'not one of the maker\'s own sites');
  refuses((m) => { m.events[0].sources[0].url = 'https://notacme.example/cloud'; }, 'not one of the maker\'s own sites');
  refuses((m) => { m.events[0].sources[0].url = 'http://acme.example/cloud'; }, 'needs an https:// link');
});

test('a law is allowed as a source', () => {
  const m = good();
  m.events[0].sources[0].url = 'https://www.legislation.gov.uk/uksi/2023/1007';
  assert.deepStrictEqual(core.allProblems([m], '2026-11-30'), []);
});

test('a source needs a short quote or words to find', () => {
  refuses((m) => { delete m.events[0].sources[0].quote; }, 'needs a short quote');
  refuses((m) => { m.events[0].sources[0].quote = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'; }, 'quote is 16 words');
  refuses((m) => { m.events[1].sources[0].find = 'one two three four five six seven eight nine'; }, 'find is for a few words');
});

test('a source read after today, or never, is refused', () => {
  refuses((m) => { m.events[0].sources[0].checked = '2026-12-01'; }, 'after today');
  refuses((m) => { delete m.events[0].sources[0].checked; }, 'needs the day it was read');
  refuses((m) => { m.events[0].reviewed = '2026-12-01'; }, 'after today');
});

test('a page is quoted once; other facts from it say what to find', () => {
  refuses((m) => { m.events[1].sources[0].quote = 'local app'; }, 'already quoted');
  refuses((m) => { m.events[1].sources[0] = Object.assign({}, m.events[0].sources[0], { url: 'https://ACME.example/cloud/#top' }); }, 'already quoted');
});

test('words that predict are refused: say what the maker said', () => {
  refuses((m) => { m.events[0].left = 'Nothing, it is dead.'; }, 'not what will happen');
  refuses((m) => { m.events[1].how = 'Acme says nothing is bricked.'; }, 'not what will happen');
  const m = good();
  m.events[1].what = 'Local control for Kill Bill: The Game';
  assert.deepStrictEqual(core.allProblems([m], '2026-11-30'), [], 'names may hold any words');
});

test('a typo in a field name is refused', () => {
  refuses((m) => { m.events[0].soruces = m.events[0].sources; }, 'unknown field');
  refuses((m) => { m.colour = 'blue'; }, 'unknown field');
});

test('off and kept events say what they need to', () => {
  refuses((m) => { delete m.events[0].left; }, 'say what keeps working');
  refuses((m) => { m.events[0].stops = 'all'; }, 'nothing is left');
  refuses((m) => { delete m.events[0].stops; }, 'stops must be');
  refuses((m) => { delete m.events[1].how; }, 'say how the maker kept it working');
  refuses((m) => { m.events[1].stops = 'part'; }, 'is for off events');
  refuses((m) => { m.events[0].date = '31/01/2026'; }, 'needs the maker\'s date');
  refuses((m) => { m.events[0].date = '2026-02-30'; }, 'needs the maker\'s date');
});

test('sentences end with a full stop, names don\'t', () => {
  refuses((m) => { m.events[0].left = 'The buttons still work'; }, 'end it with a full stop');
  refuses((m) => { m.events[0].what = 'The Acme cloud.'; }, 'no full stop');
});

test('a name belongs to one maker, and ids are unique', () => {
  const a = good(), b = good();
  b.id = 'other'; b.name = 'Other'; b.names = ['Other', 'ACME HOME'];
  b.events.forEach((e) => e.sources.forEach((s) => { s.url = s.url.replace('/cloud', '/other'); }));
  b.promise.sources[0].url = 'https://www.acme.example/other-updates';
  const found = core.allProblems([a, b], '2026-11-30');
  assert.ok(found.some((p) => p.includes('"ACME HOME" is also a name of acme')), JSON.stringify(found));
  refuses((m) => { m.events[1].id = 'cloud'; }, 'id is used twice');
  refuses((m) => { m.names.push('acme'); }, 'listed twice');
});

test('a promise gives its years and what they are counted from together', () => {
  refuses((m) => { delete m.promise.from; }, 'give years and from together');
  refuses((m) => { m.promise.from = 'forever'; }, 'from must be one of');
});

// ------------------------------------------------------------------ helpers the label uses

test('dates read plainly', () => {
  assert.strictEqual(core.formatDate('2026-01-31'), '31 January 2026');
  assert.strictEqual(core.formatDate('2027-05'), 'May 2027');
  assert.strictEqual(core.formatDate('2026-1-31'), null);
});

test('time left is in whole months, and gone once the day has passed', () => {
  assert.strictEqual(core.timeLeft('2026-11-30', '2030-10-01'), 'about 3 years and 10 months');
  assert.strictEqual(core.timeLeft('2026-11-30', '2027-11-30'), 'about 1 year');
  assert.strictEqual(core.timeLeft('2026-11-30', '2027-01-15'), 'about 1 month');
  assert.strictEqual(core.timeLeft('2026-11-30', '2026-12-15'), 'less than a month');
  assert.strictEqual(core.timeLeft('2026-11-30', '2026-11-30'), 'less than a month');
  assert.strictEqual(core.timeLeft('2026-11-30', '2026-11-29'), null);
  assert.strictEqual(core.timeLeft('2026-11-30', '2026-11'), 'less than a month');
  assert.strictEqual(core.timeLeft('2026-11-30', '2026-10'), null);
});

test('only whole domain names count as the maker\'s site', () => {
  assert.ok(core.onSite('www.belkin.com', ['belkin.com']));
  assert.ok(core.onSite('belkin.com', ['belkin.com']));
  assert.ok(!core.onSite('notbelkin.com', ['belkin.com']));
  assert.ok(!core.onSite('belkin.com.evil.example', ['belkin.com']));
  assert.strictEqual(core.hostOf('https://WWW.Belkin.com/support/wemo'), 'www.belkin.com');
  assert.strictEqual(core.hostOf('ftp://belkin.com'), null);
});

test('a maker is found by any name a shop page shows', () => {
  const list = [good()];
  assert.strictEqual(core.makerFor(list, 'ACME®').id, 'acme');
  assert.strictEqual(core.makerFor(list, '  acme home ').id, 'acme');
  assert.strictEqual(core.makerFor(list, 'Acme Homes'), null);
  assert.strictEqual(core.makerFor(list, ''), null);
  assert.strictEqual(core.makerFor(makers(), 'WEMO').id, 'belkin');
});

test('a record splits what was switched off, what is announced and what was kept working', () => {
  const m = good();
  m.events.push({ id: 'app', kind: 'off', what: 'The old app', date: '2027-03', stops: 'all', sources: m.events[0].sources });
  let r = core.record(m, '2026-11-30');
  assert.deepStrictEqual(r.off.map((e) => e.id), ['cloud']);
  assert.deepStrictEqual(r.soon.map((e) => e.id), ['app']);
  assert.deepStrictEqual(r.kept.map((e) => e.id), ['local']);
  assert.strictEqual(r.part, 1); assert.strictEqual(r.all, 0);
  r = core.record(m, '2027-04-01');
  assert.deepStrictEqual(r.off.map((e) => e.id), ['app', 'cloud']);
  assert.strictEqual(r.all, 1);
  assert.deepStrictEqual(core.record(m, '2026-11-30', true).off, [], 'nothing unreviewed goes on a label');
});

test('the code never connects to anything', () => {
  const src = fs.readFileSync(path.join(ROOT, 'core.js'), 'utf8');
  ['fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'import(', 'require('].forEach((w) => {
    assert.ok(!src.includes(w), 'core.js mentions ' + w);
  });
});

// ------------------------------------------------------------------ the checking page (tools/review.js)

const review = require('../tools/review.js');

test('the checking page gets every fact not yet reviewed, each with its own answer slot', () => {
  const makers = review.loadMakers();
  const facts = review.allFacts(makers, '2026-11-30');
  const open = makers.reduce((n, m) => n + (m.promise && !m.promise.reviewed ? 1 : 0) +
    (m.events || []).filter((e) => !e.reviewed).length, 0);
  assert.strictEqual(facts.length, open);
  assert.strictEqual(new Set(facts.map((f) => f.doc)).size, facts.length);
  facts.forEach((f) => {
    assert.ok(/^[a-z0-9-]+$/.test(f.doc), f.doc + ' must work as a database name');
    f.sources.forEach((s) => s.look.forEach((l) => {
      assert.ok(l.text.includes(l.search), f.key + ': "' + l.search + '" must be words from "' + l.text + '"');
      assert.ok(l.search.split(' ').length <= 6, f.key + ': copy a few words, not ' + l.search);
    }));
  });
});

test('an answer stands until the fact itself changes', () => {
  const e = { id: 'x', kind: 'off', what: 'Thing', date: '2026-01-31', stops: 'all',
    sources: [{ url: 'https://acme.example/a', title: 'Acme: A', quote: 'It stops.', checked: '2026-11-30' }] };
  const fp = review.fingerprint(e);
  const reread = JSON.parse(JSON.stringify(e));
  reread.sources[0].checked = '2026-12-04';
  reread.reviewed = '2026-12-05';
  assert.strictEqual(review.fingerprint(reread), fp, 're-reading the page or reviewing keeps the answer');
  const moved = JSON.parse(JSON.stringify(e));
  moved.date = '2027-01-01';
  assert.notStrictEqual(review.fingerprint(moved), fp, 'a new date asks again');
});

test('Copy words gives a few words a browser can find, and dates print like a label', () => {
  assert.strictEqual(review.searchWords('Battleborn\'s servers were shut down on January 31, 2021.'), 'servers were shut down on January');
  assert.strictEqual(review.searchWords('On June 30 … you will be unable to download or play Minecraft Earth anymore'),
    'you will be unable to download');
  assert.strictEqual(review.searchWords('8/30/2019'), '8/30/2019');
  assert.strictEqual(review.printDate('2021-01-31'), '31 JAN 2021');
  assert.strictEqual(review.printDate('2027-05'), 'MAY 2027');
});

// ------------------------------------------------------------------ run

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').join('\n     ')); }
}
console.log('\n' + (tests.length - failed) + ' of ' + tests.length + ' passed');
process.exit(failed ? 1 : 0);
