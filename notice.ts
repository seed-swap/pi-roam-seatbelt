// What the agent reads. English only: prompts are never translated.

import type { Level, Limits } from "./limits.ts";

/** Thousands of tokens, as people say them. */
const k = (tokens: number) => `${Math.round(tokens / 1000)}k`;

/**
 * The notice of `level` at `tokens`. Each names the `handoff` tool and gives the go-ahead that tool waits for, because
 * its own description forbids agents to use it unasked.
 */
export function noticeText(level: Level, tokens: number, { compactAt }: Limits): string {
	if (level === "headsUp")
		return [
			`Context heads-up: this window holds about ${k(tokens)} tokens. Automatic compaction comes at ${k(compactAt)}.`,
			"No rush. Bring the current step to a natural seam, and don't open a new front in this window. Then decide how " +
				"to go on while you still see the whole picture: branch from an earlier checkpoint if you have a tool for it, " +
				"or continue in a fresh context with `handoff`. This notice is the go-ahead `handoff` asks for. If the work is " +
				"nearly done, just finish it.",
			"The number is only a proxy. Noise, contradictions and stale detail wear attention down long before a window is " +
				"full, so if this one already feels muddled, move sooner.",
		].join("\n\n");
	return [
		`Context is getting tight: about ${k(tokens)} tokens, so roughly ${k(Math.max(0, compactAt - tokens))} are left ` +
			"before automatic compaction summarizes this window for you. You know better than a summarizer what matters.",
		"Within that room, find a good transition point: a step finished and checked, nothing half-written. Start nothing " +
			"large before it. Then branch from an earlier checkpoint if you have a tool for it, or call `handoff`; this " +
			"notice is the go-ahead it asks for.",
		"Carry over what exists only here: the goal in the person's own words, what is agreed and what still needs a yes, " +
			"decisions with their reasons, what is done and how it was checked, dead ends, open questions, and where the " +
			"files are. If you are a subagent without `handoff`, report what you have and what is left.",
	].join("\n\n");
}

/** Only the main agent with transition can act on this advice. */
export function transitionNotice(level: Level, tokens: number) {
	if (level === "headsUp")
		return `Context heads-up: about ${k(tokens)} tokens. Finish the current step, open no new front. If work remains, prepare to call transition alone, to an early checkpoint or to "start" for a fresh context.`;
	return `Context is getting tight: about ${k(tokens)} tokens. If note is available, first save as notes what will matter beyond this task. Then call transition alone with to: "start" or a checkpoint early enough to leave room. Give the outcome in headline. In message carry the goal, constraints, decisions, checks, open questions, files and next step. Files and processes stay as they are.`;
}
