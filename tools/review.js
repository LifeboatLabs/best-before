// The person's checking page (review/index.html) shows one fact at a time with Right and Wrong buttons.
// This writes review/facts.json for it: every fact not yet reviewed, in plain words, with each source and the
// words to look for on it. Run it before publishing the page:   node tools/review.js [today]
//
// Each fact carries a fingerprint (`fp`). An answer counts only while the fact still has the fingerprint it was
// given for, so changing a fact (a date, a quote, a link) puts it back on the page. Re-reading a page (`checked`)
// doesn't.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const core = require('../core.js');

const ROOT = path.join(__dirname, '..');
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const FROM = {
  launch: 'from when it first goes on sale',
  'last-made': 'from when the maker stops making it',
  'last-sold': 'from when the maker stops selling it',
  purchase: 'from the day it is bought',
};

function fingerprint(fact) {
  const copy = JSON.parse(JSON.stringify(fact));
  delete copy.reviewed;
  (copy.sources || []).forEach((s) => { delete s.checked; });
  return crypto.createHash('sha1').update(JSON.stringify(copy)).digest('hex').slice(0, 10);
}

// A few words that a browser's Find will match: the longest part between … marks, then the longest run of words
// with no quote marks or apostrophes (pages often use curly ones), at most six words.
function searchWords(text) {
  const piece = text.split('…').map((p) => p.trim()).filter(Boolean).sort((a, b) => b.length - a.length)[0] || text;
  const words = piece.split(/\s+/);
  let best = [];
  let run = [];
  for (const w of words.concat([''])) {
    if (!w || /['’‘"“”]/.test(w)) { if (run.length > best.length) best = run; run = []; } else run.push(w);
  }
  if (best.length < 2) best = words;
  return best.slice(0, 6).join(' ').replace(/[.,;:!?)]+$/, '');
}

// The date as a label printer would print it: "31 JAN 2021", or "MAY 2027" for a month.
function printDate(date) {
  const [y, m, d] = date.split('-');
  return (d ? d + ' ' : '') + MONTHS[Number(m) - 1] + ' ' + y;
}

function source(s) {
  const look = [];
  if (s.quote) look.push({ kind: 'quote', text: s.quote, search: searchWords(s.quote) });
  if (s.find) look.push({ kind: 'find', text: s.find, search: searchWords(s.find) });
  return { url: s.url, title: s.title, look };
}

function factsOf(maker, today) {
  const out = [];
  const add = (id, fact, card) => {
    if (fact.reviewed) return;
    out.push(Object.assign({
      key: maker.id + '/' + id,
      doc: maker.id + '--' + id,
      fp: fingerprint(fact),
      maker: maker.name,
      makes: maker.makes.includes('games') ? 'Game maker' : 'Gadget maker',
    }, card, { sources: fact.sources.map(source) }));
  };

  const p = maker.promise;
  if (p) {
    const lines = [['What they say', p.says]];
    if (p.years) lines.push(['How long', p.years + ' years, counted ' + FROM[p.from]]);
    add('promise', p, { title: 'Support promise', caption: 'Promise', print: p.years ? p.years + ' YEARS' : 'IN THEIR WORDS', lines });
  }

  for (const e of maker.events || []) {
    const passed = core.hasPassed(e, today);
    const lines = [['What', e.what]];
    if (e.for) lines.push(['Which ones', e.for]);
    let when = e.approx ? e.approx.charAt(0).toUpperCase() + e.approx.slice(1) + ' (the maker’s words)' : core.formatDate(e.date);
    if (e.until) when += passed ? ', the last day it worked' : ', the last day it works';
    lines.push(['When', when]);
    let caption;
    if (e.kind === 'off') {
      caption = e.until ? (passed ? 'Last day it worked' : 'Last day it works') : (passed ? 'Switched off' : 'Switches off');
      lines.push(['How much', (e.stops === 'all' ? 'All of it' : 'Part of it') + (passed ? ' stopped.' : ' stops.')]);
      if (e.lost) lines.push(['Lost', e.lost]);
      if (e.left) lines.push(['Still works', e.left]);
      if (e.refund) lines.push(['Refund', e.refund]);
    } else {
      caption = passed ? 'Kept working' : 'Will keep working';
      lines.push(['How', e.how]);
    }
    add(e.id, e, { title: e.what, caption, print: e.approx ? e.approx.toUpperCase() : printDate(e.date), lines });
  }
  return out;
}

function loadMakers() {
  const dir = path.join(ROOT, 'data', 'makers');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

// Game makers first (the first label is on Steam), then gadget makers, each in name order.
function allFacts(makers, today) {
  const games = (m) => (m.makes.includes('games') ? 0 : 1);
  const sorted = makers.slice().sort((a, b) => games(a) - games(b) || a.name.localeCompare(b.name));
  return [].concat(...sorted.map((m) => factsOf(m, today)));
}

function main() {
  const today = process.argv[2] || new Date().toISOString().slice(0, 10);
  const makers = loadMakers();
  const problems = core.allProblems(makers, today);
  if (problems.length) {
    console.error('Fix these first:\n' + problems.join('\n'));
    process.exit(1);
  }
  const facts = allFacts(makers, today);
  const out = path.join(ROOT, 'review', 'facts.json');
  fs.writeFileSync(out, '[\n' + facts.map((f) => JSON.stringify(f)).join(',\n') + '\n]\n');
  console.log(facts.length + ' facts to check, written to review/facts.json');
}

module.exports = { fingerprint, searchWords, printDate, factsOf, allFacts, loadMakers };
if (require.main === module) main();
