// A hand request is pending as long as its actual input is queued or in a live run. No local flag to lose on restart.
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { conversationId, inputDraft } from "@earendil-works/pi-roam/v1/harness";
import { InboxDoc, LiveDoc } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import type { HandCompactor } from "@earendil-works/pi-roam/v1/worker/sessions";
import { seatbeltPlugin } from "./plugin.ts";

/** A submission key the model can't choose by imitating the request text. */
const PREFIX = `${seatbeltPlugin.name}:compact:`;

/** Leave subagents and main agents without transition to Roam's ordinary manual compaction. */
export function handCompactor(current: () => OpenHarness | undefined): HandCompactor {
	return async ({ conversation, by, instructions }, ctx) => {
		const open = current();
		if (!open || open.closing) return "pass";
		const id = conversationId(conversation);
		const line = await open.durable.conversation(id, ctx);
		if (!line || (await open.durable.commit((tx) => tx.conversation(id), ctx))?.owner !== undefined) return "pass";
		if (!(await line.agent(ctx)).tools.some((t) => t.name === "transition")) return "pass";
		// A name is chosen outside: on one line and short, it can't grow into instructions of its own.
		const who = by.name
			.replace(/[\s\p{Cc}]+/gu, " ")
			.trim()
			.slice(0, 60);
		const text = `${who} used /compact and wants a fresh context now. That is this person's own request; the seatbelt only passes it on. Call transition alone with to: "start". Include any unfinished work. If nothing remains, tell your next self to report where things stand in a few lines and stop, without starting new work.${instructions === undefined ? "" : `\n\nQuote these instructions in your message wherever they still apply. Word for word:\n${instructions}`}`;
		// The page may still name the line a transition just left: place takes the request along to the new one, and refuses
		// a line a person switched away from, where Roam would compact out of sight.
		// Check and submit in the same commit, also when a caller retries after losing the reply.
		return open.place<"pending" | "sent">(
			{
				conversation,
				admit: async (tx, _key, target) => {
					const live = await tx.doc(LiveDoc, target.id);
					const inbox = await tx.doc(InboxDoc, target.id);
					for (const id of [...(live.run?.inputs ?? []), ...inbox.items.map((i) => i.id)]) {
						if ((await tx.submission(id))?.requestId?.startsWith(PREFIX)) return "pending";
					}
					const author = { kind: "plugin", plugin: seatbeltPlugin.name, name: "Context seatbelt" } as const;
					await target.admit(tx, {
						...inputDraft(author, text, []),
						requestId: PREFIX + uuidv7(),
						whenBusy: "steer",
					});
					return "sent";
				},
			},
			ctx,
		);
	};
}
