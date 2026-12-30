// testHarness replaces the sessions worker. Supply its missing registry and a tool we can withdraw.
import { defineFacet, obj } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { defineTool, HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { HandCompaction } from "@earendil-works/pi-roam/v1/worker/sessions";
export default defineFacet((host, self) => {
	host.serve(HandCompaction, { compose: (table) => table[0]?.value });
	const transition = defineTool({
		name: "transition",
		description: "Test only",
		direct: true,
		callers: ["model"],
		parameters: obj({}),
		execute: async () => ({ output: [] }),
	});
	self.contribute(HarnessPlugins, [defineExtension({ name: "janbam.beltfixture.moves", tools: [transition] })]);
});
