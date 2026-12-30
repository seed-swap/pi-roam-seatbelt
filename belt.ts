// The belt on one session's worker: measures a conversation after each round of tools, puts at most one notice of each
// level into each context window, and learns the models' window sizes, which compaction's settings need.

import type { Context } from "@earendil-works/pi-roam/v1";
import { conversationKey, inputDraft } from "@earendil-works/pi-roam/v1/harness";
import {
	type AssistantMessage,
	type CompactionSettings,
	CompactionTask,
	type ContextView,
	type Extension,
	GenerationTask,
	type HookApi,
	hook,
	type Message,
} from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Limits, levelAt, limitsFor, netAt } from "./limits.ts";
import { noticeText, transitionNotice } from "./notice.ts";
import { seatbeltPlugin } from "./plugin.ts";

/** Context windows by `provider/model`, the key Durable's compaction settings use. */
export type Windows = Readonly<Record<string, number>>;

/** What the belt needs from the worker. */
export type BeltHost = {
	/** The numbers in effect, `undefined` while the session holds no seatbelt. */
	limits(): Limits | undefined;
	/** The session's Durable harness, while open. */
	harness(): OpenHarness | undefined;
	/** Told a model's window whenever a request goes to it. */
	learned(key: string, contextWindow: number): void;
};

/** What the model counted for its last answer plus an estimate of the tool results it hasn't seen yet. */
function tokensAfter(assistant: AssistantMessage, results: readonly Message[], charsPerToken = 4): number {
	let tokens = assistant.usage.totalTokens;
	// About 4 characters a token; an image costs about this much whatever its bytes.
	for (const { content } of results)
		for (const part of typeof content === "string" ? [{ type: "text" as const, text: content }] : content)
			tokens += part.type === "text" ? Math.ceil(part.text.length / charsPerToken) : 1_500;
	return tokens;
}

/** Estimate from the last measured answer in this window. Without a reliable reading let Roam compact. */
function belowNet(view: ContextView, net: number) {
	// A retained pre-summary answer measured a different prefix. Use entry ids, not wall-clock order.
	for (let i = view.entries.length - 1; i >= 0; i--) {
		if (view.head && view.entries[i]!.id <= view.head.id) continue;
		const measured = view.contributions[i]!.findLast((m) => m.role === "assistant" && m.usage.totalTokens > 0);
		if (measured?.role !== "assistant") continue;
		return tokensAfter(measured, view.messages.slice(view.messages.lastIndexOf(measured) + 1), 3.5) < net;
	}
	return false;
}

/** The hooks that carry the belt; one array for the worker's life, so nothing is installed again. */
export function beltHooks(host: BeltHost): NonNullable<Extension["hooks"]> {
	const windowOf = async (api: HookApi, context: Context) => {
		const ref = (await api.agent(context)).model;
		const contextWindow =
			ref === undefined ? undefined : api.models.getModel(ref.provider, ref.modelId)?.contextWindow;
		return ref === undefined || !contextWindow ? undefined : { key: `${ref.provider}/${ref.modelId}`, contextWindow };
	};

	return [
		// A session stuck on failing compactions never gets to a request. Its first failure teaches the window here, so
		// the next try has the room.
		hook(CompactionTask, {
			beforeCompact: async (asked, api, context) => {
				const model = await windowOf(api, context);
				if (!model) return;
				host.learned(model.key, model.contextWindow);
				// The harness threshold is session-wide. Decline an early cut only here; never change a subagent's threshold,
				// persist policy in the person's settings, or decline an overflow recovery.
				const open = host.harness();
				const configured = host.limits();
				if (
					!open ||
					!configured ||
					asked.reason !== "threshold" ||
					netAt(model.contextWindow) <= configured.compactAt
				)
					return;
				if (
					(await open.main(context)) !== conversationKey(api.conversationId) ||
					!(await api.agent(context)).tools.some((t) => t.name === "transition")
				)
					return;
				const line = await open.durable.conversation(api.conversationId, context);
				if (line && belowNet(await line.context(context), netAt(model.contextWindow))) return { kind: "decline" };
			},
		}),
		hook(GenerationTask, {
			// Compaction is decided before a request, so a model's first request in this worker still has Roam's setting.
			beforeRequest: async (_asked, api, context) => {
				const model = await windowOf(api, context);
				if (model) host.learned(model.key, model.contextWindow);
			},

			// Between tool rounds the run is alive and the next step reads a steer: the one moment a notice can change
			// what the agent does without starting a run of its own.
			afterTools: async (assistantId, resultIds, api, context) => {
				const configured = host.limits();
				const model = await windowOf(api, context);
				const open = host.harness();
				if (!open) return;
				const conversation = await open.durable.conversation(api.conversationId, context);
				if (configured === undefined || model === undefined || conversation === undefined) return undefined;

				const read = async (id: typeof assistantId) => (await api.entry(id, context))?.model ?? [];
				const assistant = (await read(assistantId)).find((message) => message.role === "assistant");
				if (assistant === undefined) return undefined;
				const tokens = tokensAfter(assistant, (await Promise.all(resultIds.map(read))).flat());
				const limits = limitsFor(model.contextWindow, configured);
				const level = levelAt(tokens, limits);
				if (level === undefined) return undefined;

				// Once per level and window: Durable answers a known request id with the submission it already has, also
				// after a restart. The window is named by the entry it starts with, so a fresh one is warned anew.
				const main = (await open.main(context)) === conversationKey(api.conversationId);
				// afterTools runs on the line a successful transition just left. Never queue another steer there.
				if (
					!main &&
					(await open.durable.commit((tx) => tx.conversation(api.conversationId), context))?.owner === undefined
				)
					return;
				const moves = main && (await api.agent(context)).tools.some((t) => t.name === "transition");
				const repeat = moves && level === "tight" ? Math.floor((tokens - limits.tightAt) / 25000) : 0;
				const text = moves ? transitionNotice(level, tokens) : noticeText(level, tokens, limits);
				const { head } = await conversation.context(context);
				const requestId = `${seatbeltPlugin.name}.${level}.${head?.id ?? "start"}.${limits.compactAt}${moves ? `.move.${repeat}` : ""}`;
				const author = { kind: "plugin", plugin: seatbeltPlugin.name, name: "Context seatbelt" } as const;
				await conversation.submit(
					// A stopped run must stay stopped, so an idle conversation refuses the notice.
					{
						...inputDraft(author, text, []),
						requestId,
						whenBusy: "steer",
						whenIdle: "reject",
					},
					context,
				);
				return undefined;
			},
		}),
	];
}

/** Durable's compaction settings for the models known so far. */
export function compactionFor(windows: Windows, configured: Limits | undefined): CompactionSettings {
	if (configured === undefined) return {};
	return {
		modelOverrides: Object.fromEntries(
			Object.entries(windows).map(([key, contextWindow]) => [
				key,
				{
					reserveTokens: contextWindow - limitsFor(contextWindow, configured).compactAt,
					// Off: it would start 32k below the number the agent was told.
					backgroundTokens: 0,
				},
			]),
		),
	};
}
