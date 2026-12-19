export interface Settings {
	/** Pixel size of the image link a locked sticker is sent as. */
	size: number
}

export const DefaultSettings: Settings = { size: 160 }
export const SIZES = [64, 128, 160, 256, 320] as const

export interface Sticker {
	id: string
	name: string
	format_type: number
	available?: boolean
	guild_id?: string
	pack_id?: string
}

// Discord's StickerFormat: 1 PNG, 2 APNG, 3 LOTTIE, 4 GIF.
const EXT: Record<number, string> = { 1: 'png', 2: 'png', 4: 'gif' }

/** Image link for a sticker, or null for Lottie stickers (they have no image file). */
export function stickerUrl(sticker: Sticker, size: number): string | null {
	const ext = EXT[sticker.format_type]
	if (!ext) return null
	return `https://media.discordapp.net/stickers/${sticker.id}.${ext}?size=${size}&name=${encodeURIComponent(sticker.name)}`
}

/** A sticker record as Discord passes it around (props, stores). */
export function isSticker(v: unknown): v is Sticker {
	return (
		!!v &&
		typeof v === 'object' &&
		typeof (v as Sticker).id === 'string' &&
		typeof (v as Sticker).format_type === 'number'
	)
}

/** Which patches applied this session (shown in settings for troubleshooting). */
export const status: Record<string, string> = {}

/** Sticker functions found in Discord this session (for the report). */
export const found: string[] = []
