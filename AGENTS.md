# Instructions for coding agents

OK-Mobile is the phone app for OK-Manager: a web page without a framework in `web/`, inside a thin Android shell in `android/`. Read [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the structure, and [docs/PROTOCOL.md](docs/PROTOCOL.md) before touching anything between phone and PC.

## Always

- Never commit, push, tag, release, or write on GitHub (issues, pull requests, comments) without the maintainer's consent for that very step. Show what it would be first.
- Never publish anything personal. Examples use made-up names and addresses (`GAMING-PC`, `100.64.0.1`). `npm test` checks this; do not weaken that check.
- Never change how the connected projects (OK-WW, BetterGI, ...) behave. Use only their documented switches, and read their own documentation first.
- Never write to a user's installed OK-Manager or to the folders of their projects while testing. Use the pretend PC.

## While working

- No dependencies. Node.js, a browser and the Android SDK are enough.
- Texts in the code are Simplified Chinese, short and in everyday words: t`...`. Add the English by hand, then run `npm run i18n`.
- Comments are in English and say why, not what.
- What the phone shows is worked out in `web/src/logic/`, where it can be tested without a page. Each folder only uses what stands below it.
- The PC decides what can be started or changed. The phone shows it and does not repeat the rules.
- A change to the protocol has to work with an older app and an older PC.
- Change `web/src/demo/demo-pc.js` together with the rules of the real PC.

## Before saying that it is done

1. `npm test` and `npm run test:browser`.
2. `npm run test:phone` when `android/` or notifications have changed.
3. A line in both changelogs when a user notices the change.
4. Say plainly what was not tested.
