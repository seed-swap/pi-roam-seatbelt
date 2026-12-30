// The three numbers as fields, saved together because their order is checked together.

import { Button, Input, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingSettingsProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { LimitsValue, SeatbeltKind } from "./contract.ts";
import { messages } from "./messages.ts";

/** What the part reads. */
export const SETTINGS_READ = ["limits"] as const;

/** The fields, in the order an agent meets them. */
const FIELDS = ["headsUpAt", "tightAt", "compactAt"] as const;

/** Shows the numbers, with fields and Save for whoever may edit. */
export function SeatbeltSettings({ held, readOnly }: ThingSettingsProps<typeof SeatbeltKind, typeof SETTINGS_READ>) {
	const { limits } = held.data;
	const edit = readOnly ? undefined : held.can.edit;
	const action = useAction(held);
	const { t } = useMessages(messages);
	// Only what was typed and not saved yet, so someone else's change shows in the other fields.
	const [typed, setTyped] = useState<Partial<Record<keyof LimitsValue, string>>>({});
	const [unreadable, setUnreadable] = useState(false);
	const save = async () => {
		if (edit === undefined) return;
		const next = { ...limits };
		for (const field of FIELDS)
			next[field] = Number((typed[field] ?? String(limits[field])).replaceAll(/[\s.,_]/g, ""));
		const bad = FIELDS.some((field) => !Number.isSafeInteger(next[field]) || next[field] === 0);
		setUnreadable(bad);
		if (bad) return;
		const result = await action.run((ctx) => edit.setLimits(next, ctx));
		if (result.kind === "done") setTyped({});
	};
	return (
		<Stack gap="small" data-seatbelt>
			<Text>{t("note")}</Text>
			{FIELDS.map((field) => (
				<Stack gap="xxSmall" key={field}>
					<Text>{t(field)}</Text>
					<Input
						aria-label={t(field)}
						data-seatbelt-field={field}
						inputMode="numeric"
						onChange={(event) => setTyped({ ...typed, [field]: event.currentTarget.value })}
						readOnly={edit === undefined}
						value={typed[field] ?? String(limits[field])}
					/>
				</Stack>
			))}
			{edit === undefined || Object.keys(typed).length === 0 ? null : (
				<Button data-seatbelt-save disabled={action.pending} onClick={save}>
					{t("save")}
				</Button>
			)}
			<ErrorLine text={unreadable ? t("noNumber") : action.error} />
		</Stack>
	);
}
