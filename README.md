# Best Before

A best before date for games and gadgets that need their maker's servers.

**Work in progress, due January 2027.** Right now this repository holds the facts Best Before will show, and the
rules every fact has to follow.

Best Before will add a small label to Steam and Amazon product pages. Does it need the maker's servers? How long has
the maker promised to keep it going? What has that maker switched off, or kept working, before? Every fact links to
the maker's own words.

## What's here now

- [`data/makers/`](data/makers): one file per maker (16 so far). Each says what the maker has switched off, what it
  kept working without its servers, and what it promises about support.
- [`core.js`](core.js): the rules every fact follows, and the summaries the label will be built from.
- [`tests/unit.test.js`](tests/unit.test.js): checks every fact against the rules. GitHub runs it on every change,
  and you can run it yourself with `node tests/unit.test.js` (nothing to install).

## The rules for facts

- Every fact comes from the maker's own website, or from a law. Not news stories, not forums, not us.
- Each fact has a link, a short quote (or the words to look for on the page) and the day someone read it.
- Quotes are short, 15 words at most, and each page is quoted once. They're there so you can find the fact on the
  page, not to copy the page.
- Best Before says what the maker said, never what will happen. It will never say "this will die".
- A fact only goes on a label once a person has checked it against its page.

## Why "best before" and not "use by"

Most things keep working after the date. They just stop getting fixes, or stop working if the maker's servers go.
UK consumer group Which? called the support date
["an effective tech 'best before' date"](https://www.which.co.uk/news/article/new-security-laws-for-smart-devices-aGJO50M7C3jo).

## Help

Know a maker's own page that says when something was switched off, or how long it will be supported?
[Open an issue](https://github.com/LifeboatLabs/best-before/issues/new) with the link.

## Licence

The code is under the [MIT licence](LICENSE). The facts in [`data/`](data) are under
[CC BY 4.0](data/LICENSE.md): use them for anything, just credit Best Before. The short quotes are the makers' own
words, there so anyone can check each fact, and they belong to the makers.

Best Before is part of [Lifeboat Labs](https://lifeboatlabs.github.io): free tools for when something you rely on
shuts down, alongside [Save Your Game](https://github.com/LifeboatLabs/save-your-game),
[Kill Switch](https://github.com/LifeboatLabs/kill-switch), [Keep Playing](https://github.com/LifeboatLabs/keep-playing)
and [Endgame](https://github.com/LifeboatLabs/endgame).
