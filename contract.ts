// The seatbelt: one per Pi, holding the three token counts. Data only, every facet imports it.

import { admin, editor, int, method, obj, type Static, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { seatbeltPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/** A token count. The floor keeps a slip of the finger from compacting every session at once. */
const Tokens = int({ min: 50_000, max: 10_000_000 });

/** The three token counts (`Limits`). */
export const LimitsValue = obj({ headsUpAt: Tokens, tightAt: Tokens, compactAt: Tokens });

/** The one seatbelt of this Pi. Agents get its Use, which is what makes the notices reach them. */
export const SeatbeltKind = seatbeltPlugin.thing("limits", {
	version: 1,
	state: { limits: LimitsValue },
	methods: {
		// All three at once, because their order is checked together.
		setLimits: method(LimitsValue),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["limits"], atLeast: viewer },
		use: { label: messages.message("tickUse"), for: "agents", gives: ["read"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "setLimits"],
			atLeast: { people: editor, agents: admin },
		},
	},
	seed: { name: "Context seatbelt", input: {} },
});

/** The three token counts as they travel. */
export type LimitsValue = Static<typeof LimitsValue>;
