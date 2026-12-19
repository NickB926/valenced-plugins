export interface Settings {
	/** Gift button next to the text box. */
	gift: boolean
	/** Microphone (voice message) button. */
	voice: boolean
	/** Custom typing indicators + the sheet that opens when you tap one. */
	typing: boolean
	/** Voice call button at the top of DMs and group DMs. */
	call: boolean
	/** Video call button at the top of DMs and group DMs. */
	video: boolean
	/** Call button next to Message on user profiles. */
	profileCall: boolean
	/** Discord Quest promos ("Get Reward!" banners). */
	quests: boolean
}

export const DefaultSettings: Settings = { gift: true, voice: true, typing: true, call: true, video: false, profileCall: true, quests: true }

/** Names of Quest pieces hidden this session (shown in settings). */
export const hiddenQuests = new Set<string>()
