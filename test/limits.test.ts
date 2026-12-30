// Where the points fall for the windows the house's models have.
import assert from "node:assert/strict";
import { it } from "node:test";
import { DEFAULT_LIMITS, levelAt, limitsFor } from "../limits.ts";
import { noticeText } from "../notice.ts";

it("keeps the configured numbers where the window holds them", () =>
	assert.deepEqual(limitsFor(1_000_000, DEFAULT_LIMITS), DEFAULT_LIMITS));

it("shrinks all three together and leaves room for the summary in a smaller window", () => {
	assert.deepEqual(limitsFor(500_000, DEFAULT_LIMITS), { headsUpAt: 360_000, tightAt: 405_000, compactAt: 450_000 });
	assert.deepEqual(limitsFor(272_000, DEFAULT_LIMITS), { headsUpAt: 177_600, tightAt: 199_800, compactAt: 222_000 });
	assert.equal(limitsFor(8_192, DEFAULT_LIMITS).compactAt, 6_144);
});

it("gives the most urgent notice that is due", () => {
	const at = (tokens: number) => levelAt(tokens, DEFAULT_LIMITS);
	assert.deepEqual([at(399_999), at(400_000), at(450_000)], [undefined, "headsUp", "tight"]);
});

it("says how much is left before compaction", () =>
	assert.match(noticeText("tight", 452_300, DEFAULT_LIMITS), /about 452k tokens, so roughly 48k are left/));
