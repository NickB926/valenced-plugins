const CDN = 'https://cdn.discordapp.com'
const SIZE = 4096

/** Full-quality CDN link for an image hash: animated ones ("a_…") stay animated. */
export function imageUrl(path: string, hash: string | null | undefined): string | null {
	if (!hash || typeof hash !== 'string') return null
	const ext = hash.startsWith('a_') ? 'gif' : 'png'
	return `${CDN}/${path}/${hash}.${ext}?size=${SIZE}`
}

export interface Item {
	label: string
	url: string
}

export function guildItems(guild: any): Item[] {
	if (!guild?.id) return []
	const out: Item[] = []
	const push = (label: string, url: string | null) => url && out.push({ label, url })
	push('View server icon', imageUrl(`icons/${guild.id}`, guild.icon))
	push('View server banner', imageUrl(`banners/${guild.id}`, guild.banner))
	push('View invite background', imageUrl(`splashes/${guild.id}`, guild.splash))
	push('View discovery background', imageUrl(`discovery-splashes/${guild.id}`, guild.discoverySplash ?? guild.discovery_splash))
	return out
}

export function userItems(user: any, profile: any, member: any, guildId?: string): Item[] {
	if (!user?.id) return []
	const out: Item[] = []
	const push = (label: string, url: string | null) => url && out.push({ label, url })
	push('View avatar', imageUrl(`avatars/${user.id}`, user.avatar))
	if (guildId && member?.avatar)
		push('View server avatar', imageUrl(`guilds/${guildId}/users/${user.id}/avatars`, member.avatar))
	push('View banner', imageUrl(`banners/${user.id}`, profile?.banner ?? user.banner))
	if (guildId && member?.banner)
		push('View server banner', imageUrl(`guilds/${guildId}/users/${user.id}/banners`, member.banner))
	return out
}
