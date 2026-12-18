export interface Settings {
	/** Gift button next to the text box. */
	gift: boolean
	/** Microphone (voice message) button. */
	voice: boolean
	/** Custom typing indicators + the sheet that opens when you tap one. */
	typing: boolean
}

export const DefaultSettings: Settings = { gift: true, voice: true, typing: true }
