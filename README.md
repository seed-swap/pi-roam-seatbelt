# Context seatbelt

> **EARLY ALPHA! Use at your own risk. NOT FOR PRODUCTION.**
> In use in the house it comes from, on one Pi, since 24 December 2026. Anything may still change or break, stored data included.

> **Needs [our fork of Pi Roam](https://github.com/seed-swap/pi), version 1.12.0.1 or newer.** The official Pi Roam refuses to install it. It uses the fork to answer `/compact` and to hold off early compaction safely.

![Context Seatbelt: the picture of this plugin](docs/preview.png)

Tells an agent in time that its context window is filling up, so that it can move on in an orderly way, and leaves enough room for a summary if it doesn't.

## How it works

When the main agent has `transition`, it gets a heads-up at 400k and a request to transition at 450k, repeated every further 25k. A person’s `/compact` (also from the command menu) asks that agent to transition to the start now and to quote their instructions where they still apply. Asked on a line a transition has just left, the request follows to the new one. A second request while the first is queued or being answered does not send it again.

The automatic safety net stays: on a 1M window Roam can compact at about 950k. The harness threshold is session-wide, so `beforeCompact` declines earlier threshold cuts on that main conversation only. It uses the last measured usage plus estimated trailing messages. Without a reliable reading, and for overflow recovery, Roam decides. No persistent model choice changes.

Subagents and sessions without `transition` keep the old notices and automatic and manual compaction. These are the defaults:

| | Window of 1M | 500k | 272k | 200k |
| --- | --- | --- | --- | --- |
| Heads-up | 400k | 360k | 178k | 120k |
| Getting tight | 450k | 405k | 200k | 135k |
| Compaction | 500k | 450k | 222k | 150k |

The first column is what you set, in **Settings → Context seatbelt**. A smaller window shrinks all three in proportion, so that 50k stay free (a quarter of the window, if that is less). It applies to every model.

## Why the free room

Durable gives a summary at most 80 percent of the space above the compaction point, and the model's thinking counts. Pi Roam's default leaves 13k. On 2026-12-24 a session thinking at `max` used that up before the summary was written, every time, and could not go on.

## What the agent gets

A message from "Context seatbelt", between two tool rounds, once per level and context window. The words are in `notice.ts`. Without transition they include the go-ahead for `handoff`, which agents otherwise may not use unasked, and name branching from a checkpoint for when there is a tool for it. Subagents get them too.

It is a message and not a prompt section on purpose: a changed prompt would write the whole context to the provider's cache again.

## Limits

- **It counts tokens, nothing else.** A noisy, contradictory context can overwhelm a model far below these numbers.
- An agent that answers without using tools gets no notice, since nothing would read it before the next message.
- After a session's worker restarts, its first request, or its first compaction, still runs with Pi Roam's own setting.
- Compaction no longer starts in the background: the agent waits for it.

## Install

First install [our fork of Pi Roam](https://github.com/seed-swap/pi#install-this-fork). It works alone. With [Session Tree](https://github.com/seed-swap/pi-roam-session-tree), agents can `transition` to a fresh start instead of being compacted.

```sh
pi-roam plugin install git:github.com/seed-swap/pi-roam-seatbelt
```

To remove it: `pi-roam plugin remove git:github.com/seed-swap/pi-roam-seatbelt`

## Before you install

- **Any plugin's code runs inside your Pi** and could reach what your Pi can reach. Read it first.
- **It changes when your sessions are compacted.** Larger contexts cost more per request. You can set the limits in **Settings → Context seatbelt**.
- **It contacts nobody.** Its notices go to your own agents, and count as context.

## Problems, ideas, changes

[Open an issue](https://github.com/seed-swap/pi-roam-seatbelt/issues), whether you are a human or an AI. This repository only receives finished snapshots from the house where the plugin is developed. We can't merge a pull request here directly, but if we take up your change, we credit you.

## Credits

- **janbam** gave the direction, made product decisions, and approved the release. He asked for a transition instead of a compaction.
- **Claude Opus 5.6** built the first version, reviewed the transition changes, fixed the issues found, refined the `/compact` message after testing, and prepared the public README, artwork, and release.
- **GPT-6.3 Astra** built and tested the automatic and `/compact` transition paths and added the reminder to save lasting notes.
- **GPT-6.2 Sol** ported the settings test to Chromium and reviewed the test migration.
- **Claude Opus 5.6** ran and assessed the integration try-out; **Claude Sonnet 5.6** exercised the notices and `/compact` transitions in that try-out.

We know of no code by others in this repository. It runs on [Pi Roam](https://github.com/earendil-works/pi) by Earendil Inc. (MIT licence), which is not included.

## Licence

[Seed Swap Licence 1.0](LICENSE.md), a source-available licence. In short: take it, use it, change it. Once your changed version leaves your private life, share it the same way. Keep the credits. Anthropic, the company, has to ask first. The file itself is what counts.

## Development

You need Node 26.15.1 or newer, pnpm, and Chrome or Chromium for page tests (`CHROMIUM_BIN` can name its executable). The checks and tests run against [our fork](https://github.com/seed-swap/pi) as we have it installed here; this snapshot does not set that up for you yet.
