export interface Settings {
	/** Optional manual override for the embed server. Empty = DEFAULT_DOMAIN. */
	domain: string
}

/** Fixed public address of the igembed server (a Vercel proxy in front of it). */
export const DEFAULT_DOMAIN = 'instaview-embed.vercel.app'

export const DefaultSettings: Settings = { domain: '' }

// Whole instagram.com links (with or without www./m.).
const IG = /https?:\/\/(?:www\.|m\.)?instagram\.com\/[^\s<>()]*/gi

export function cleanDomain(d: unknown): string {
	return String(d || '')
		.trim()
		.replace(/^https?:\/\//i, '')
		.replace(/\/+$/, '')
}

// Same path on the embed server, tracking junk dropped, ?img_index kept.
function target(link: string, domain: string): string {
	try {
		const u = new URL(link)
		const n = u.searchParams.get('img_index')
		return `https://${domain}${u.pathname}${n && /^\d+$/.test(n) ? `?img_index=${n}` : ''}`
	} catch {
		return link.replace(
			/^https?:\/\/(?:www\.|m\.)?instagram\.com/i,
			`https://${domain}`,
		)
	}
}

export function fix(text: unknown, domainSetting: unknown): unknown {
	if (typeof text !== 'string' || !text) return text
	const domain = cleanDomain(domainSetting) || DEFAULT_DOMAIN
	return text.replace(IG, (link, offset: number) => {
		// Already inside a masked link [text](url): just swap the address.
		if (text.slice(Math.max(0, offset - 2), offset) === '](')
			return target(link, domain)
		// Show "Instagram" instead of the server address.
		return `[Instagram](${target(link, domain)})`
	})
}
