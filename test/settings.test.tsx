// The Settings part in a browser: grouped digits are read as people write them, and all three numbers go in one write.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { IdOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { SeatbeltKind } from "../contract.ts";
import { DEFAULT_LIMITS } from "../limits.ts";
import { SETTINGS_READ, SeatbeltSettings } from "../settings.tsx";

/** No inner route is needed to edit the limits. */
const NO_ROUTE = { value: undefined, inner: [], go: () => {}, replace: () => {} };

/** Holds the seeded seatbelt as the Settings view does. */
function Settings({ pi, belt }: { readonly pi: WorkspaceId; readonly belt: IdOf<typeof SeatbeltKind> }) {
	const hold = useThing(SeatbeltKind, pi, belt, SETTINGS_READ);
	return hold.kind === "ready" ? (
		<SeatbeltSettings held={hold.held} readOnly={false} kept={null} route={NO_ROUTE} thing={belt} workspace={pi} />
	) : null;
}

it("saves what was typed together with the numbers left alone", async () => {
	const page = await componentPage({ as: "owner", builtIns: ["things"] });
	const seeded = (await page.things.placesIn(page.pi)).find(({ kind }) => kind === SeatbeltKind.name);
	assert.ok(seeded);
	page.render(<Settings pi={page.pi} belt={ids.thing(seeded.thing, SeatbeltKind)} />);
	const field = await page.screen.findByRole<HTMLInputElement>("textbox", { name: "Heads-up at" });
	assert.equal(field.value, "400000");
	await page.user.clear(field);
	await page.user.type(field, "350.000");
	await page.user.click(page.screen.getByRole("button", { name: "Save" }));
	await page.loaded();
	const writes = page.calls.log.filter(({ method }) => method === "setLimits");
	assert.deepEqual(
		writes.map(({ args }) => args),
		[[{ ...DEFAULT_LIMITS, headsUpAt: 350_000 }]],
	);
	assert.equal(field.value, "350000");
	assert.ok(page.screen.queryByRole("button", { name: "Save" }) === null);
});
