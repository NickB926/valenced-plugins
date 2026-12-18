export interface LegacyTheme {
	name?: string
	description?: string
	authors?: { name: string }[]
	semanticColors?: Record<string, string[]>
	rawColors?: Record<string, string>
	background?: { url?: string; alpha?: number; blur?: number }
	plus?: { icons?: Record<string, string> }
}

export interface Settings {
	/** Link the theme was loaded from. */
	url: string
	/** The downloaded theme, kept on the phone so it works offline. */
	theme: LegacyTheme | null
	fetchedAt: number
}

export const DefaultSettings: Settings = { url: '', theme: null, fetchedAt: 0 }

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/**
 * Old (pre-redesign) semantic color names → the names newer Discord reads.
 * Kettu translated these itself; Valenced does not. A theme's own value for a
 * new name always wins over a translated one.
 */
const RENAMES: Record<string, string[]> = {
	BACKGROUND_PRIMARY: ['BACKGROUND_BASE_LOW'],
	BACKGROUND_SECONDARY: ['BACKGROUND_BASE_LOWER', 'CHANNEL_BACKGROUND_DEFAULT', 'PANEL_BG'],
	BACKGROUND_TERTIARY: ['BACKGROUND_BASE_LOWEST'],
	BACKGROUND_SECONDARY_ALT: ['BACKGROUND_SURFACE_HIGH'],
	BACKGROUND_FLOATING: ['BACKGROUND_SURFACE_HIGHER', 'MOBILE_TOAST_BACKGROUND_DEFAULT'],
	BACKGROUND_NESTED_FLOATING: ['BACKGROUND_SURFACE_HIGHEST'],
	BACKGROUND_MOBILE_SECONDARY: ['MOBILE_FLOATINGBAR_BACKGROUND', 'MOBILE_FLOATINGBAR_BACKGROUND_HIGHER'],
	REDESIGN_CHAT_INPUT_BACKGROUND: ['MOBILE_CHATINPUT_BACKGROUND_DEFAULT'],
	KEYBOARD: ['MOBILE_KEYBOARD_PANEL_BACKGROUND'],
	BG_BACKDROP: ['BACKGROUND_SCRIM'],
	BACKGROUND_MODIFIER_ACCENT: ['BORDER_SUBTLE'],
	TEXT_NORMAL: ['TEXT_DEFAULT'],
	HEADER_PRIMARY: ['TEXT_STRONG', 'MOBILE_TEXT_HEADING_PRIMARY'],
	TEXT_MUTED: ['TEXT_SUBTLE'],
	TEXT_DANGER: ['TEXT_FEEDBACK_CRITICAL'],
	CHANNELS_DEFAULT: ['CHANNEL_NAME'],
	INTERACTIVE_NORMAL: ['INTERACTIVE_ICON_DEFAULT', 'INTERACTIVE_TEXT_DEFAULT', 'ICON_DEFAULT'],
	INTERACTIVE_HOVER: ['INTERACTIVE_ICON_HOVER', 'INTERACTIVE_TEXT_HOVER'],
	INTERACTIVE_ACTIVE: ['INTERACTIVE_ICON_ACTIVE', 'INTERACTIVE_TEXT_ACTIVE', 'ICON_STRONG'],
}

/** `[dark, light, midnight?]` per semantic name, with old names also copied to their new names. */
export function translateSemantic(sem: Record<string, string[]> = {}): Record<string, string[]> {
	const out: Record<string, string[]> = { ...sem }
	for (const [old, news] of Object.entries(RENAMES)) {
		const value = sem[old]
		if (!value) continue
		for (const name of news) if (!sem[name] && !out[name]) out[name] = value
	}
	return out
}

/** `{ semantic: { dark, darker, light, midnight }, raw }` for the themes API. */
export function themeColors(theme: LegacyTheme) {
	const dark: Record<string, string> = {}
	const light: Record<string, string> = {}
	const midnight: Record<string, string> = {}
	for (const [name, values] of Object.entries(translateSemantic(theme.semanticColors))) {
		if (!Array.isArray(values)) continue
		const [d, l, m] = values
		if (d && HEX.test(d)) dark[name] = d
		// Single-value themes (like most Kettu themes) are dark-only; keep them dark in light mode too.
		const lv = l ?? d
		if (lv && HEX.test(lv)) light[name] = lv
		const mv = m ?? d
		if (mv && HEX.test(mv)) midnight[name] = mv
	}
	const raw: Record<string, string> = {}
	for (const [name, value] of Object.entries(theme.rawColors ?? {}))
		if (typeof value === 'string' && HEX.test(value)) raw[name] = value
	return { semantic: { dark, darker: dark, light, midnight }, raw }
}

/** GitHub page links (".../blob/...") → direct file links, which the image loader can open. */
export function directUrl(url: string): string {
	const m = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+?)(?:\?.*)?$/i.exec(url.trim())
	return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : url.trim()
}

export function themeBackground(theme: LegacyTheme) {
	const bg = theme.background
	if (!bg?.url || !/^https?:\/\//i.test(bg.url)) return undefined
	return {
		path: directUrl(bg.url),
		// Kettu: alpha = how visible the image is, with see-through chat on top.
		// Valenced: surfaces sit over the image at `dimming` (default 0.7, which
		// hides most of it), so use full image opacity and dim by 1 - alpha.
		opacity: 1,
		dimming: typeof bg.alpha === 'number' ? Math.min(1, Math.max(0, 1 - bg.alpha)) : 0.3,
		blur: typeof bg.blur === 'number' ? bg.blur : undefined,
	}
}

export function iconColors(theme: LegacyTheme | null): Record<string, string> {
	const out: Record<string, string> = {}
	for (const [name, color] of Object.entries(theme?.plus?.icons ?? {}))
		if (typeof color === 'string' && HEX.test(color)) out[name] = color
	return out
}

export async function fetchTheme(url: string): Promise<LegacyTheme> {
	const res = await fetch(directUrl(url), { cache: 'no-store' } as RequestInit)
	if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`)
	const theme = (await res.json()) as LegacyTheme
	if (!theme || typeof theme !== 'object' || (!theme.semanticColors && !theme.rawColors && !theme.plus))
		throw new Error("That link isn't a Kettu/Vendetta theme")
	return theme
}

export const GROUP = 'nickb926.themes-plus'
