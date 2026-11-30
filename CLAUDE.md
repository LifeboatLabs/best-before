# Best Before: notes for Claude

A best before date for games and gadgets that need their maker's servers: a label on Steam and Amazon product pages
(a browser extension), a phone page where you paste a link, and `npx best-before <link>`. Every fact comes from the
maker's own pages. Due January 2027. Part of Lifeboat Labs (https://lifeboatlabs.github.io), same family as Save Your
Game, Kill Switch, Keep Playing and Endgame.

## Files
- `core.js`: the rules (`problems`, `allProblems`), dates (`formatDate`, `timeLeft`), `makerFor` (the maker a shop
  page's publisher or brand name means) and `record` (what a maker switched off, has announced, kept working and has
  promised to keep working). No browser APIs, so the tests run it in Node and the extension can load it as it is.
- `data/makers/<id>.json`: one maker each.
  - `names`: how it appears on shop pages (Steam's publisher, Amazon's brand), compared case-insensitively.
  - `sites`: its own domains. Every source must be on one of them, or a law (`core.OFFICIAL`).
  - `lists`: the maker's own pages listing what it has switched off. `promise`: what it says about support length
    (`years` and `from`: launch, last-made, last-sold or purchase).
  - `events`: `off` (it switched something off, or said when; `stops` all or part, `left` what keeps working,
    `until: true` when the date is the last day it works) and `kept` (it kept something working without its servers;
    `how`). Future dates are announcements: `record` calls them `soon` and `promised`.
- `tests/unit.test.js`: every fact against the rules, and the checker itself on one broken thing at a time.
  `.github/workflows/check.yml` runs it on every push and pull request.
- `review/index.html`: the person's checking page, one fact at a time with Right, Wrong and Can't tell. Published as
  their private page "Check the facts" (artifact 129693a8-ea40-4f88-bf66-5c7d9911720a) with `review/facts.json`, which
  `node tools/review.js` writes (not kept in git). Answers are in the page's database, collection `answers`, one
  document per fact (`<maker>--<fact>`: `answer`, `note`, `day`, `fp`); read them with db_query. Where the answer is
  right and `fp` still matches (`fingerprint` in tools/review.js), set `reviewed` to its `day`; fix the wrong ones;
  then run tools/review.js and republish facts.json alone (publish_files, patch mode).

## Rules
- No build step, no dependencies, plain JavaScript. Nothing connects anywhere: the label will carry the whole list
  inside the extension, so it never tells anyone which pages someone looks at (a test checks core.js).
- Every fact is the maker's own words on its own site, or a law. Never news, forums, wikis or us.
- Each source has `url`, `title`, `checked` (the day it was read) and a `quote` (15 words at most, the fewest that
  prove the fact; use … to skip words) or `find` (a few words to search the page for). Quote each page once across the
  whole dataset; other facts from that page use `find`.
- `reviewed` (a day) is set only after the person has checked the fact against its page. Labels show reviewed facts
  only (`core.record(maker, today, true)`).
- Sentences say what the maker said, never what will happen: "die", "dead", "kill", "brick" are refused in sentences.
  Names keep the maker's own words ("Suicide Squad: Kill the Justice League").
- Fair records: count what a maker kept working (offline modes, local apps) as well as what it switched off.
- Write for non-technical people: plain words, say what to do next.
- The first facts (30 November 2026) were read through web search while WebFetch was limited until 4 December. Re-read
  those pages when you can and update `checked`.

## Plan (agreed 30 November 2026)
1. Week of 30 Nov: fact format, checker, first 50 makers (54 done on day one).
2. 7 Dec: 300 games (publishers' pages, Kill Switch scans). The person starts checking labels on a review page with
   Right and Wrong buttons, about 30 a day.
3. 14 Dec: 300 gadgets (dated promises, ones already switched off, ones that work without the maker's servers).
4. 21 Dec: the label on Steam pages. 5. 28 Dec: Amazon UK and US, private test versions in the Chrome and Firefox stores.
6. 4 Jan: phone page, open data file, `npx best-before`. 7. 11 Jan: testers, about 1,000 labels.
8. 18 Jan: README, GIF, store pages, demo video (the person records it on their PC, we add captions).
9. Launch Tuesday 26 January 2027. The person chose not to use Hacker News (30 Nov), so: r/StopKillingGames,
   r/homeassistant, r/smarthome and others (each after reading its rules), X, and the gaming and gadget press.
   Some subreddits ban AI-written posts: there the person writes the post from our notes.

## Facts that will change (re-check these)
- SYNDUALITY Echo of Ada: Bandai Namco will announce the exact end date (now "after May 2027").
- 2K's status page moves dates. Save Your Game holds the same games in `core.GAMES`: keep the two in step.
- New World goes offline 31 January 2027. SmartThings' Home Assistant cutoff is 15 December 2026.
- Neato: Vorwerk is phasing out the cloud from October 2025; no exact end date found yet.

## Still to add (no maker's own page found yet)
- Makers: Epic Games (Rumbleverse: only a Chinese FAQ; Paragon's old page now shows something else), Wyze (Cam v1: only
  forum copies of the email), Humane (check what the Ai Pin still did offline), Nexon's Warhaven (only a Korean
  notice), Niantic (Wizards Unite), Best Buy's Insignia Connect (only customer Q&A), Daybreak, NCSoft (WildStar),
  Behaviour (Dead by Daylight Mobile), Wargaming, Hi-Rez, Sega, NetEase. Eufy, tado, Jabra, Fossil: no support
  period found. Bosch: the manual's support-period text was cut off in search.
- Events for makers we have: Logitech's Harmony Link and Harmony (no dated page), Google's Fitbit changes and Nest
  Secure (its page gives no date), Amazon's Astro for Business, Square Enix's Marvel's Avengers delisting, NETGEAR's
  R7000 (an advisory says End of Support, no date), Rockstar's L.A. Noire and Max Payne 3 on PS3 and Xbox 360
  (the FAQ was cut off in search).

## Tests
`node tests/unit.test.js` (no dependencies). Run before pushing.

## Commits
Author commits as `LifeboatLabs <361480394+LifeboatLabs@users.noreply.github.com>`.
