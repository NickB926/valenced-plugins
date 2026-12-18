export interface Settings {
	/** Link to a Vendetta/Bunny theme with a Themes+ `plus.icons` section. */
	url: string
	/** Icon name → hex color, as last downloaded from `url`. */
	icons: Record<string, string>
	/** When `icons` was downloaded (ms), for the settings page. */
	fetchedAt: number
}

export const DefaultSettings: Settings = { url: '', icons: {}, fetchedAt: 0 }

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/** Download a theme and pull out its Themes+ icon colors. */
export async function fetchIconColors(url: string): Promise<Record<string, string>> {
	const res = await fetch(url.trim())
	if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`)
	const theme = await res.json()
	const icons = theme?.plus?.icons
	if (!icons || typeof icons !== 'object')
		throw new Error('This theme has no Themes+ icon colors (no "plus.icons")')
	const out: Record<string, string> = {}
	for (const [name, color] of Object.entries(icons))
		if (typeof color === 'string' && HEX.test(color)) out[name] = color
	if (!Object.keys(out).length) throw new Error('No valid icon colors found')
	return out
}
