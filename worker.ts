// Fastens the belt on a session's worker: its hooks through the held seatbelt, its compaction points through the
// harness's run settings.

// Needs our fork of Pi Roam: answering /compact. Upstream has no such module, so this facet fails to build there.
import "@earendil-works/pi-roam/v1/janbam-fork";
import { contribute, defineFacet, withTicks } from "@earendil-works/pi-roam/v1";
import { againWhen, HarnessSettings, SessionHarness, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { HandCompaction } from "@earendil-works/pi-roam/v1/worker/sessions";
import { beltHooks, compactionFor, type Windows } from "./belt.ts";
import { SeatbeltKind } from "./contract.ts";
import { handCompactor } from "./hand.ts";
import type { Limits } from "./limits.ts";
import { seatbeltPlugin } from "./plugin.ts";

export default defineFacet((host) => {
	contribute(host, seatbeltPlugin.id("belt"), (self) => {
		const harness = self.registry(SessionHarness);
		const limits = self.writable<{ readonly now: Limits | null }>({ now: null });
		const windows = self.writable<Windows>({});
		self.contribute(
			HandCompaction,
			handCompactor(() => (limits.value.now ? harness.value : undefined)),
		);
		const hooks = beltHooks({
			limits: () => limits.value.now ?? undefined,
			harness: () => (harness.value?.closing === false ? harness.value : undefined),
			learned: (key, contextWindow) => {
				if (windows.value[key] !== contextWindow) windows.set({ ...windows.value, [key]: contextWindow });
			},
		});

		// Read at each decision, so a changed number counts from the next request.
		self.contribute(
			HarnessSettings,
			self.derive([windows, limits], ([known, { now }]) => ({ compaction: compactionFor(known, now ?? undefined) })),
		);

		// Withdrawn Use or a removed seatbelt gives Roam's own behaviour back.
		thingHarness(self, SeatbeltKind, (things) => {
			const nearest = things.at(-1);
			const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");
			limits.set({ now: use?.limits.value ?? null });
			if (use === undefined) return {};
			return { hooks, again: againWhen([use.limits], (now) => JSON.stringify(now)) };
		});
	});
});
