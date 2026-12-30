// Where the two notices and compaction fall for a model: the configured token counts, brought down for a window too
// small for them. Pure, so the arithmetic is tested without a session.

/** Token counts at which an agent hears of its context, and at which Pi Roam compacts it. */
export type Limits = { readonly headsUpAt: number; readonly tightAt: number; readonly compactAt: number };

/** What applies until someone sets something else. */
export const DEFAULT_LIMITS: Limits = { headsUpAt: 400_000, tightAt: 450_000, compactAt: 500_000 };

/** The notices, by urgency. */
export type Level = "headsUp" | "tight";

/**
 * Room kept free above the compaction point. Durable lets a summary, its thinking included, use 80 percent of it. With
 * Durable's own 16,384 a model thinking at `max` ran out before it had written the summary, and the session was stuck.
 */
const SUMMARY_ROOM = 50_000;

/** Last safe point even if Pi ignores every notice. Small windows give at most a quarter to the summary. */
export function netAt(contextWindow: number) {
	return contextWindow - Math.min(SUMMARY_ROOM, Math.floor(contextWindow / 4));
}

/** `limits` for a model with a window of `contextWindow` tokens, in the same proportions when it can't hold them. */
export function limitsFor(contextWindow: number, limits: Limits): Limits {
	const compactAt = Math.min(limits.compactAt, netAt(contextWindow));
	const scale = compactAt / limits.compactAt;
	return {
		headsUpAt: Math.round(limits.headsUpAt * scale),
		tightAt: Math.round(limits.tightAt * scale),
		compactAt,
	};
}

/** The most urgent notice due at `tokens`, if any. */
export function levelAt(tokens: number, limits: Limits): Level | undefined {
	if (tokens >= limits.tightAt) return "tight";
	return tokens >= limits.headsUpAt ? "headsUp" : undefined;
}

/** Whether the three come in the order they are named for. */
export function inOrder({ headsUpAt, tightAt, compactAt }: Limits): boolean {
	return headsUpAt < tightAt && tightAt < compactAt;
}
