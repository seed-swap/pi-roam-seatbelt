// The belt in a real session worker with a faux model. Its 128k window puts the points at 76.8k, 86.4k and 96k.
import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ids,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import {
	type FauxResponseStep,
	fauxAssistantMessage,
	fauxText,
	fauxToolCall,
	type Message,
	ROOT_CONVERSATION_ID,
} from "@earendil-works/pi-roam/v1/worker";
import { MainDoc } from "@earendil-works/pi-roam/v1/worker/harness";
import { HandCompaction } from "@earendil-works/pi-roam/v1/worker/sessions";

// A test plugin must have a root disjoint from the plugin under test.
const FIXTURE = await mkdtemp(join(tmpdir(), "seatbelt-fixture-"));
after(() => rm(FIXTURE, { recursive: true }));
await cp(new URL("./fixture/", import.meta.url), FIXTURE, { recursive: true });
const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, FIXTURE, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [ROOT, FIXTURE] }, context);
});
afterEach(async () => {
	try {
		assert.deepEqual(h.errors, []);
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

/** Text of about `tokens` tokens. */
const filler = (tokens: number) => "abc ".repeat(tokens);

/** A step that calls a script answering `text`. */
const round = (text = "ok") =>
	fauxAssistantMessage([fauxToolCall("codemode", { code: `return ${JSON.stringify(text)}` })], {
		stopReason: "toolUse",
	});

/** The notices among `messages`, by their first words. */
const notices = (messages: readonly Message[]) =>
	messages
		.filter((message) => message.role === "user")
		.flatMap(({ content }) =>
			typeof content === "string" ? [content] : content.map((p) => (p.type === "text" ? p.text : "")),
		)
		.filter((text) => /^Context (heads-up|is getting tight)/.test(text))
		.map((text) => (text.startsWith("Context heads-up") ? "headsUp" : "tight"));

/** The final answer, noting the notices its request carried. */
const last =
	(seen: string[][]): FauxResponseStep =>
	(request) => {
		seen.push(notices(request.messages));
		return fauxAssistantMessage([fauxText("Done.")]);
	};

it("stays quiet in a small context", async () => {
	const seen: string[][] = [];
	h.respond([round(), last(seen)]);
	await h.ask("Hello", context);
	assert.deepEqual(seen, [[]]);
});

it("says each notice once per window, in the run it concerns, also after a restart", async () => {
	const seen: string[][] = [];
	h.respond([round(), round(), last(seen)]);
	await h.ask(filler(78_000), context);
	assert.deepEqual(seen, [["headsUp"]]);

	await h.restart(context);
	h.respond([round(), last(seen)]);
	await h.ask("Go on", context);
	assert.deepEqual(seen[1], ["headsUp"]);

	h.respond([round(), round(), last(seen)]);
	await h.ask(filler(9_000), context);
	assert.deepEqual(seen[2], ["headsUp", "tight"]);
});

/** The summaries on the root line. */
const summaries = async () => {
	const conversation = await (await h.harness(context)).durable.conversation(ROOT_CONVERSATION_ID, context);
	const { items } = await conversation!.entries({}, 50, undefined, context);
	return items.filter(({ kind }) => kind === "pi.compaction").length;
};

it("leaves a 1M window with transition alone above 500k and summarizes it only above the net", async () => {
	h.respond([
		(_request, _options, _state, model) => {
			// The test provider has no big model. This is its own object, so the worker reads the new window from here on.
			model.contextWindow = 1_000_000;
			return fauxAssistantMessage([fauxText("Hi.")]);
		},
		last([]),
		last([]),
	]);
	await h.ask("Hello", context);
	await h.ask(filler(450_000), context);
	// About 510k: Roam starts a threshold compaction, which the belt declines.
	await h.ask(filler(60_000), context);
	assert.equal(await summaries(), 0);

	// About 960k: above 950k, and still inside the window.
	h.respond([fauxAssistantMessage([fauxText("The summary.")]), last([])]);
	await h.ask(filler(450_000), context);
	assert.equal(await summaries(), 1);
});

it("compacts at the number it announced, where Pi Roam alone would go on, and warns the new window afresh", async () => {
	const seen: string[][] = [];
	h.respond([round(), last(seen)]);
	await h.ask(filler(78_000), context);
	assert.equal(await summaries(), 0);

	// 98k: above 96k, below the 111k at which Durable's own setting would block.
	h.respond([fauxAssistantMessage([fauxText("The summary.")]), round(), last(seen)]);
	await h.ask(filler(20_000), context);
	assert.equal(await summaries(), 1);

	h.respond([round(), last(seen)]);
	await h.ask(filler(60_000), context);
	// The first window's notice went into the summary, so this one is new.
	assert.deepEqual([seen[0], seen[1], seen[2]], [["headsUp"], [], ["headsUp"]]);
});

it("passes a hand request back without transition and places only one input until the run ends", async () => {
	const open = await h.harness(context);
	await open.ready(context);
	const line = (await open.durable.conversation(ROOT_CONVERSATION_ID, context))!;
	const handle = (await h.host.registry(HandCompaction, context)).value!;
	const request = {
		by: { kind: "person", person: ids.person("jan"), name: "Jan" },
		instructions: "Keep this.\nExactly.",
		conversation: conversationKey(line.id),
	} as const;
	const transition = (await line.agent(context)).tools.find((t) => t.name === "transition")!;
	await line.configure({ tools: { remove: [transition] } }, context);
	assert.equal(await handle(request, context), "pass");
	await line.configure({ tools: null }, context);
	const release = Promise.withResolvers<void>();
	h.respond([
		async () => {
			await release.promise;
			return fauxAssistantMessage([fauxText("done")]);
		},
	]);
	try {
		assert.equal(await handle(request, context), "sent");
		assert.equal(await handle(request, context), "pending");
		const inputs = (await line.context(context)).messages.filter((m) => m.role === "user");
		assert.equal(inputs.length, 1);
		assert.ok(JSON.stringify(inputs).includes("Keep this.\\nExactly."));
	} finally {
		release.resolve();
	}
});

it("takes a hand request along when a transition moves the line before it is placed", async () => {
	const open = await h.harness(context);
	h.respond([last([]), last([])]);
	await h.ask("Hello", context);
	const line = (await open.durable.conversation(ROOT_CONVERSATION_ID, context))!;
	const newest = (await line.entries({}, 1, undefined, context)).items[0]!;
	const next = await line.fork(newest.id, { ownership: { kind: "ownerless" } }, context);
	const [from, to] = [conversationKey(line.id), conversationKey(next.id)];
	// What MainLine writes for a transition; the harness fixture has no sessions worker to do it.
	open.markMainDoc();
	await open.durable.commit(async (tx) => {
		Object.assign(await tx.doc(MainDoc), { main: to, past: [from], follows: { [from]: to } });
	}, context);
	const handle = (await h.host.registry(HandCompaction, context)).value!;
	const by = { kind: "person", person: ids.person("jan"), name: "Jan" } as const;
	assert.equal(await handle({ by, instructions: "Keep the plan.", conversation: from }, context), "sent");
	const { items } = await next.entries({}, 50, undefined, context);
	assert.equal(items.filter(({ model }) => JSON.stringify(model ?? []).includes("Keep the plan.")).length, 1);
});
