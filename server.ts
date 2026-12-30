// Keeps the seatbelt's numbers.

import { defineFacet, invalid } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { LimitsValue, SeatbeltKind } from "./contract.ts";
import { DEFAULT_LIMITS, inOrder } from "./limits.ts";
import { messages } from "./messages.ts";
import { seatbeltPlugin } from "./plugin.ts";

/** The stored numbers, the defaults until someone changes them. */
const Stored = seatbeltPlugin.thingValue(SeatbeltKind, "stored", {
	version: 1,
	schema: LimitsValue,
	empty: { ...DEFAULT_LIMITS },
});

export default defineFacet((host) => {
	thingServer(host, SeatbeltKind, {
		values: [Stored],
		implement: ({ thing, self }) => {
			const stored = Stored.at(self, thing);
			return {
				limits: () => stored.value,
				setLimits: async (limits, ctx) => {
					// Out of order, a notice would come after the compaction it announces.
					if (!inOrder(limits))
						throw invalid("args", "seatbelt: headsUpAt < tightAt < compactAt", {
							message: messages.message("order"),
						});
					await stored.update(() => ({ ...limits }), ctx);
					return null;
				},
			};
		},
	});
});
