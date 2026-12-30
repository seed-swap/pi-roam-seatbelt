// The texts people read.

import { seatbeltPlugin } from "./plugin.ts";

/** The plugin's catalog. */
export const messages = seatbeltPlugin.messages({
	en: {
		kindTitle: "Context seatbelt",
		tickRead: "Read",
		tickUse: "Use",
		tickEdit: "Edit",
		headsUpAt: "Heads-up at",
		tightAt: "Getting tight at",
		compactAt: "Fallback compaction at",
		note: "In tokens. Smaller windows scale all three down. When Pi can transition, compaction waits until only the summary room is left.",
		order: "The heads-up has to come before the second notice, and that one before compaction.",
		save: "Save",
		noNumber: "Write a whole number of tokens, such as 400000.",
	},
});
