/*
 * Best Before: the rules every fact follows, and the summaries the label is built from.
 * No browser APIs, so the unit tests run it in Node and the extension can load it as it is.
 *
 * Every fact comes from the maker's own words: a link to the maker's own site (or a law), a short quote or the
 * words to look for on that page, and the day someone read it. Until a person has checked a fact against its
 * page, it has no `reviewed` day, and nothing unreviewed goes on a label.
 */
(function (root) {
  'use strict';
  var core = {};

  core.VERSION = '0.1.0';
  core.HOME = 'https://lifeboatlabs.github.io/best-before/';
  core.REPO = 'https://github.com/LifeboatLabs/best-before';

  core.MAKES = ['games', 'gadgets'];
  // off: the maker switched something off, or has said when it will.
  // kept: the maker did something so a thing keeps working without its servers (an offline mode, a local app...).
  core.KINDS = ['off', 'kept'];
  // all: nothing works afterwards. part: some of it keeps working (`left` says what).
  core.STOPS = ['all', 'part'];
  // What a promise is counted from: the day it went on sale, the day it was last made, the day it stopped being
  // sold, or the day you buy it.
  core.FROM = ['launch', 'last-made', 'last-sold', 'purchase'];
  core.QUOTE_WORDS = 15; // quotes are there so anyone can find the fact on the page, not to copy the page
  core.FIND_WORDS = 8;
  // Laws and regulators. A fact may cite these as well as the maker's own sites.
  core.OFFICIAL = ['legislation.gov.uk', 'gov.uk', 'europa.eu', 'ftc.gov', 'ca.gov'];
  // The label says what the maker said, never what will happen to anything.
  core.PREDICTS = /\b(die|dies|died|dying|dead|death|kill|kills|killed|killing|brick|bricks|bricked|doomed)\b/i;

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December'];

  // ------------------------------------------------------------------ small helpers

  core.isDay = function (s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  };
  core.isMonth = function (s) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(s));
    return !!m && +m[2] >= 1 && +m[2] <= 12;
  };
  core.isDate = function (s) { return core.isDay(s) || core.isMonth(s); };

  // "2026-01-31" reads "31 January 2026"; "2027-05" reads "May 2027".
  core.formatDate = function (s) {
    if (core.isDay(s)) return +s.slice(8) + ' ' + MONTHS[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4);
    if (core.isMonth(s)) return MONTHS[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4);
    return null;
  };

  // A month-only date counts as its last day, so "January 2026" hasn't passed until January is over.
  core.dayOf = function (s) { return core.isMonth(s) ? s + '-31' : s; };

  // Whole months from one day to another, in plain words. null once the day has passed.
  core.timeLeft = function (from, to) {
    if (!core.isDay(from) || !core.isDate(to)) return null;
    var a = from.split('-').map(Number), b = core.dayOf(to).split('-').map(Number);
    var months = (b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0);
    if (core.dayOf(to) < from) return null;
    if (months < 1) return 'less than a month';
    var y = Math.floor(months / 12), m = months % 12, parts = [];
    if (y) parts.push(y + (y === 1 ? ' year' : ' years'));
    if (m) parts.push(m + (m === 1 ? ' month' : ' months'));
    return 'about ' + parts.join(' and ');
  };

  core.words = function (s) { return String(s).trim().split(/\s+/).filter(Boolean).length; };

  core.hostOf = function (url) {
    var m = /^https:\/\/([a-z0-9.-]+)(?::\d+)?(?:[/?#]|$)/i.exec(String(url));
    return m ? m[1].toLowerCase() : null;
  };
  // Whole domain names only: "belkin.com" covers "www.belkin.com", never "notbelkin.com".
  core.onSite = function (host, sites) {
    return !!host && sites.some(function (s) { return host === s || host.slice(-(s.length + 1)) === '.' + s; });
  };
  // The same page however it's written: no #part, no trailing slash, host in lower case.
  core.pageKey = function (url) {
    var u = String(url).split('#')[0].replace(/\/+$/, '');
    var host = core.hostOf(u);
    return host ? u.replace(/^https:\/\/[^/?#]+/i, 'https://' + host) : u;
  };

  // How a name on a shop page is compared: "WeMo®" and "wemo" are the same.
  core.norm = function (name) {
    return String(name || '').toLowerCase().replace(/[®™©]/g, '').replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  };

  // ------------------------------------------------------------------ the rules

  var MAKER_KEYS = ['id', 'name', 'makes', 'names', 'sites', 'lists', 'promise', 'events'];
  var EVENT_KEYS = ['id', 'kind', 'what', 'for', 'date', 'until', 'approx', 'stops', 'lost', 'left', 'refund', 'how',
    'sources', 'reviewed'];
  var PROMISE_KEYS = ['says', 'years', 'from', 'sources', 'reviewed'];
  var SOURCE_KEYS = ['url', 'title', 'quote', 'find', 'checked'];

  function isText(s) { return typeof s === 'string' && s.trim() === s && s.length > 0; }

  // Everything wrong with one maker, in plain words. Empty when it follows every rule.
  // `today` is "YYYY-MM-DD": nobody can have read a page after today.
  core.problems = function (maker, today) {
    var out = [];
    function say(where, text) { out.push(where + ': ' + text); }
    if (!maker || typeof maker !== 'object' || Array.isArray(maker)) return ['the file must hold one maker'];

    Object.keys(maker).forEach(function (k) { if (MAKER_KEYS.indexOf(k) < 0) say(k, 'unknown field (a typo?)'); });
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(maker.id || '')) say('id', 'use lowercase letters, numbers and dashes');
    if (!isText(maker.name)) say('name', 'missing');
    if (!Array.isArray(maker.makes) || !maker.makes.length ||
        !maker.makes.every(function (m) { return core.MAKES.indexOf(m) >= 0; })) {
      say('makes', 'say "games", "gadgets" or both');
    }
    var seen = {};
    if (!Array.isArray(maker.names) || !maker.names.length) say('names', 'list the names it goes by on shop pages');
    else maker.names.forEach(function (n) {
      if (!isText(n) || !core.norm(n)) say('names', 'a name is empty');
      else if (seen[core.norm(n)]) say('names', '"' + n + '" is listed twice');
      seen[core.norm(n)] = true;
    });
    var sites = Array.isArray(maker.sites) ? maker.sites : [];
    if (!sites.length) say('sites', 'list the maker\'s own websites');
    sites.forEach(function (s) {
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) say('sites', '"' + s + '" should be a bare domain like belkin.com');
    });
    var allowed = sites.concat(core.OFFICIAL);

    function checkText(where, value, sentence) {
      if (value === undefined) return;
      if (!isText(value)) { say(where, 'must be text'); return; }
      // Only sentences are ours; names are the maker's ("Suicide Squad: Kill the Justice League").
      if (sentence && core.PREDICTS.test(value)) say(where, 'say what the maker said, not what will happen ("' + value.match(core.PREDICTS)[0] + '")');
      if (sentence && !/[.!?]$/.test(value)) say(where, 'is a sentence, so end it with a full stop');
      if (!sentence && /\.$/.test(value)) say(where, 'is a name, not a sentence: no full stop');
    }

    function checkSources(where, sources) {
      if (!Array.isArray(sources) || !sources.length) { say(where, 'needs at least one source'); return; }
      sources.forEach(function (src, i) {
        var at = where + ' source ' + (i + 1);
        if (!src || typeof src !== 'object') { say(at, 'must be an object'); return; }
        Object.keys(src).forEach(function (k) { if (SOURCE_KEYS.indexOf(k) < 0) say(at, k + ' is an unknown field (a typo?)'); });
        var host = core.hostOf(src.url);
        if (!host) say(at, 'needs an https:// link');
        else if (!core.onSite(host, allowed)) say(at, host + ' is not one of the maker\'s own sites (' + sites.join(', ') + ') or a law');
        if (!isText(src.title)) say(at, 'needs a title');
        if (src.quote === undefined && src.find === undefined) say(at, 'needs a short quote, or the words to look for on the page');
        if (src.quote !== undefined) {
          if (!isText(src.quote)) say(at, 'quote must be text');
          else if (core.words(src.quote) > core.QUOTE_WORDS) say(at, 'quote is ' + core.words(src.quote) + ' words; keep it to ' + core.QUOTE_WORDS + ' or fewer (use … to skip words)');
        }
        if (src.find !== undefined) {
          if (!isText(src.find)) say(at, 'find must be text');
          else if (core.words(src.find) > core.FIND_WORDS) say(at, 'find is for a few words to search for, ' + core.FIND_WORDS + ' at most');
        }
        if (!core.isDay(src.checked)) say(at, 'needs the day it was read, like 2026-11-30');
        else if (today && src.checked > today) say(at, 'was read on ' + src.checked + ', which is after today');
      });
    }

    function checkReviewed(where, fact) {
      if (fact.reviewed === undefined) return;
      if (!core.isDay(fact.reviewed)) say(where, 'reviewed must be a day, like 2026-12-01');
      else if (today && fact.reviewed > today) say(where, 'reviewed on ' + fact.reviewed + ', which is after today');
    }

    // Pages where the maker lists what it has switched off, so anyone can see the whole record.
    if (maker.lists !== undefined) checkSources('lists', maker.lists);

    var p = maker.promise;
    if (p !== undefined) {
      if (!p || typeof p !== 'object') say('promise', 'must be an object');
      else {
        Object.keys(p).forEach(function (k) { if (PROMISE_KEYS.indexOf(k) < 0) say('promise', k + ' is an unknown field (a typo?)'); });
        if (!isText(p.says)) say('promise', 'needs "says": the promise in plain words');
        checkText('promise says', p.says, true);
        if (p.years !== undefined && !(typeof p.years === 'number' && p.years > 0 && p.years <= 30)) say('promise', 'years must be a number of years');
        if (p.from !== undefined && core.FROM.indexOf(p.from) < 0) say('promise', 'from must be one of ' + core.FROM.join(', '));
        if ((p.years === undefined) !== (p.from === undefined)) say('promise', 'give years and from together');
        checkSources('promise', p.sources);
        checkReviewed('promise', p);
      }
    }

    var events = maker.events;
    if (!Array.isArray(events)) { say('events', 'must be a list (it can be empty if there is a promise)'); events = []; }
    if (!events.length && p === undefined) say('events', 'a maker needs at least one event or a promise');
    var ids = {};
    events.forEach(function (e, i) {
      var at = 'event ' + ((e && e.id) || i + 1);
      if (!e || typeof e !== 'object') { say(at, 'must be an object'); return; }
      Object.keys(e).forEach(function (k) { if (EVENT_KEYS.indexOf(k) < 0) say(at, k + ' is an unknown field (a typo?)'); });
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id || '')) say(at, 'id: use lowercase letters, numbers and dashes');
      else if (ids[e.id]) say(at, 'id is used twice');
      ids[e.id] = true;
      if (core.KINDS.indexOf(e.kind) < 0) say(at, 'kind must be "off" or "kept"');
      if (!isText(e.what)) say(at, 'needs "what": what was switched off or kept working');
      checkText(at + ' what', e.what, false);
      checkText(at + ' for', e['for'], false);
      if (!core.isDate(e.date)) say(at, 'needs the maker\'s date, like 2026-01-31 (or 2026-01 if only the month is known)');
      // until: the maker's date is the last day it works ("available until 31 December"), not the day it stops.
      if (e.until !== undefined && e.until !== true) say(at, 'until is either true or left out');
      checkText(at + ' approx', e.approx, false);
      ['lost', 'left', 'refund', 'how'].forEach(function (k) { checkText(at + ' ' + k, e[k], true); });
      if (e.kind === 'off') {
        if (core.STOPS.indexOf(e.stops) < 0) say(at, 'stops must be "all" (nothing works afterwards) or "part"');
        if (e.stops === 'part' && e.left === undefined) say(at, 'say what keeps working ("left")');
        if (e.stops === 'all' && e.left !== undefined) say(at, 'stops is "all", so nothing is left');
        if (e.how !== undefined) say(at, '"how" is for kept events');
      }
      if (e.kind === 'kept') {
        if (!isText(e.how)) say(at, 'say how the maker kept it working ("how")');
        ['stops', 'lost', 'left', 'refund'].forEach(function (k) { if (e[k] !== undefined) say(at, '"' + k + '" is for off events'); });
      }
      checkSources(at, e.sources);
      checkReviewed(at, e);
    });
    return out;
  };

  // Rules across makers: a name belongs to one maker, and each page is quoted once (other facts from the
  // same page say what to look for instead). Returns problems prefixed with the maker's id.
  core.allProblems = function (makers, today) {
    var out = [], names = {}, ids = {}, quoted = {};
    makers.forEach(function (m) {
      core.problems(m, today).forEach(function (p) { out.push((m && m.id) + ': ' + p); });
      if (!m || typeof m !== 'object') return;
      if (ids[m.id]) out.push(m.id + ': two makers have this id');
      ids[m.id] = true;
      [m.name].concat(m.names || []).forEach(function (n) {
        var k = core.norm(n);
        if (k && names[k] && names[k] !== m.id) out.push(m.id + ': "' + n + '" is also a name of ' + names[k]);
        if (k) names[k] = m.id;
      });
      core.facts(m).concat(Array.isArray(m.lists) ? [{ id: 'lists', sources: m.lists }] : []).forEach(function (f) {
        (f.sources || []).forEach(function (s) {
          if (!s || s.quote === undefined) return;
          var key = core.pageKey(s.url);
          if (quoted[key]) out.push(m.id + ': ' + s.url + ' is already quoted (' + quoted[key] + '); use "find" here instead');
          else quoted[key] = m.id + ' ' + f.id;
        });
      });
    });
    return out;
  };

  // Every fact a maker has: its promise (id "promise") and its events.
  core.facts = function (maker) {
    var list = [];
    if (maker && maker.promise && typeof maker.promise === 'object') list.push(Object.assign({ id: 'promise' }, maker.promise));
    ((maker && Array.isArray(maker.events)) ? maker.events : []).forEach(function (e) { if (e && typeof e === 'object') list.push(e); });
    return list;
  };

  // ------------------------------------------------------------------ what the label is built from

  // The maker a shop page means, from the name it shows (Steam's publisher, Amazon's brand).
  core.makerFor = function (makers, name) {
    var n = core.norm(name);
    if (!n) return null;
    for (var i = 0; i < makers.length; i++) {
      var m = makers[i];
      if ([m.name].concat(m.names || []).some(function (x) { return core.norm(x) === n; })) return m;
    }
    return null;
  };

  // Has the maker's date passed? "Available until 31 December" has passed from 1 January; "stops on 31 January"
  // has passed on 31 January.
  core.hasPassed = function (e, today) {
    var day = core.dayOf(e.date);
    return e.until ? day < today : day <= today;
  };

  // A maker's record on a given day, newest first: what it has switched off (off), what it has said it will switch
  // off (soon), what it kept working without its servers (kept) and what it has said it will (promised).
  // `reviewedOnly` leaves out facts nobody has checked against their page yet (labels always pass true).
  core.record = function (maker, today, reviewedOnly) {
    var off = [], soon = [], kept = [], promised = [];
    (maker.events || []).forEach(function (e) {
      if (reviewedOnly && !e.reviewed) return;
      var passed = core.hasPassed(e, today);
      if (e.kind === 'kept') (passed ? kept : promised).push(e);
      else (passed ? off : soon).push(e);
    });
    var newest = function (a, b) { return core.dayOf(b.date) < core.dayOf(a.date) ? -1 : core.dayOf(b.date) > core.dayOf(a.date) ? 1 : 0; };
    off.sort(newest); kept.sort(newest);
    soon.sort(function (a, b) { return -newest(a, b); });
    promised.sort(function (a, b) { return -newest(a, b); });
    return {
      off: off, soon: soon, kept: kept, promised: promised,
      all: off.filter(function (e) { return e.stops === 'all'; }).length,
      part: off.filter(function (e) { return e.stops === 'part'; }).length
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.BestBefore = core;
})(this);
