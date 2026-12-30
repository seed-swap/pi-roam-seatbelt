// The seatbelt's place in Settings.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { HistoryIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { SeatbeltKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { SETTINGS_READ, SeatbeltSettings } from "./settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, SeatbeltKind, {
		title: messages.message("kindTitle"),
		icon: HistoryIcon,
		views: [],
		configuration: true,
		settings: { component: SeatbeltSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});
