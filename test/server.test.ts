// The stored numbers: the defaults first, a change kept, an order that makes no sense refused.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, refused, within } from "@earendil-works/pi-roam/v1/testing";
import { SeatbeltKind } from "../contract.ts";
import { DEFAULT_LIMITS } from "../limits.ts";
import { seatbeltPlugin } from "../plugin.ts";
import server from "../server.ts";

let k: KindServer<typeof SeatbeltKind>;
beforeEach(async () => {
	const root = fileURLToPath(new URL("../", import.meta.url));
	k = await kindServer({ name: seatbeltPlugin.name, root, server }, SeatbeltKind, context);
});
afterEach(() => k.close());

it("starts with the defaults, keeps a change and refuses notices that would come after compaction", async () => {
	const ann = await k.person("Ann");
	const belt = await k.thingIn(k.pi);
	await k.holding(ann, k.pi, belt, async (ref, ctx) => {
		await until(ref.limits!, (now) => now.compactAt === DEFAULT_LIMITS.compactAt, within("the defaults", ctx));
		const next = { headsUpAt: 300_000, tightAt: 350_000, compactAt: 400_000 };
		await ref.setLimits!(next, ctx);
		await until(ref.limits!, (now) => now.compactAt === 400_000, within("the change", ctx));
		await refused(ref.setLimits!({ ...next, tightAt: 450_000 }, ctx), "invalid", "order");
		assert.deepEqual(ref.limits!.value, next);
	});
});
