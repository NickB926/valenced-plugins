import { Stores } from '@valenced/discord/flux'
import { instead } from '@valenced/patcher'
import { ReactJSXRuntime } from '@valenced/react'
import { cleanName, DefaultSettings, stats } from './clean'
import SettingsComponent from './settings'
import type { Settings } from './clean'

type Fn = (...args: any[]) => any
const store = (name: string) => (Stores as Record<string, any>)[name]

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage, logger }) {
		const settings = () => ({ ...DefaultSettings, ...jsonStorage.cache })

		/** Original channel name (and "#name") → cleaned, only for names that change. */
		let names = new Map<string, string>()
		let dirty = true
		let builtAt = 0

		const rebuild = () => {
			dirty = false
			builtAt = Date.now()
			const s = settings()
			const next = new Map<string, string>()
			if (!s.fonts && !s.emojis) return void (names = next)
			try {
				const Channels = store('ChannelStore')
				const Guilds = store('GuildStore')
				const guildIds: string[] =
					Guilds?.getGuildIds?.() ?? Object.keys(Guilds?.getGuilds?.() ?? {})
				const add = (name: unknown) => {
					if (typeof name !== 'string' || !name || next.has(name)) return
					const clean = cleanName(name, s)
					if (clean !== name) {
						next.set(name, clean)
						next.set(`#${name}`, `#${clean}`)
					}
				}
				let found = 0
				const sources = new Set<string>()
				const addAll = (list: unknown, source: string) => {
					const items = Array.isArray(list) ? list : list && typeof list === 'object' ? Object.values(list) : []
					for (const item of items as any[]) {
						const c = item?.channel ?? item
						if (typeof c?.name === 'string') {
							found++
							sources.add(source)
							add(c.name)
						}
					}
				}
				const GuildChannels = store('GuildChannelStore')
				for (const id of guildIds) {
					try {
						addAll(Channels?.getMutableGuildChannelsForGuild?.(id), 'mutable')
					} catch {}
					try {
						const groups = GuildChannels?.getChannels?.(id)
						if (groups && typeof groups === 'object')
							for (const g of Object.values<any>(groups)) addAll(g, 'guildChannels')
					} catch {}
				}
				// Whatever the store has loaded overall (threads, DMs' group names).
				try {
					addAll(Channels?.getMutableGuildChannels?.(), 'allGuild')
				} catch {}
				stats.found = found
				stats.changed = next.size / 2
				stats.source = [...sources].join(', ') || 'none'
			} catch (e) {
				logger.warn(`[CleanChannelNames] couldn't read channels: ${e}`)
			}
			names = next
		}

		const markDirty = () => {
			dirty = true
		}
		for (const name of ['ChannelStore', 'GuildStore']) {
			const s = store(name)
			if (typeof s?.addChangeListener === 'function') {
				s.addChangeListener(markDirty)
				cleanup(() => s.removeChangeListener?.(markDirty))
			}
		}
		cleanup(jsonStorage.subscribe(markDirty))

		const swap = (v: unknown): unknown => {
			if (typeof v === 'string') return names.get(v) ?? v
			if (Array.isArray(v) && v.some(x => typeof x === 'string' && names.has(x)))
				return v.map(x => (typeof x === 'string' ? (names.get(x) ?? x) : x))
			return v
		}

		// Channel names are drawn as text children (and sometimes a `title`/`name`
		// prop). Swap only exact channel names, so message text is never touched.
		for (const method of ['jsx', 'jsxs'] as const) {
			cleanup(
				instead(ReactJSXRuntime as any, method, function (this: unknown, args: any[], orig: Fn) {
					const props = args[1]
					if (props && typeof props === 'object') {
						if (dirty && (Date.now() - builtAt > 2000 || !names.size)) rebuild()
						if (names.size) {
							let changed: Record<string, unknown> | undefined
							for (const key in props) {
								if (key === 'style' || key === 'key') continue
								const v = props[key]
								if (typeof v !== 'string' && !Array.isArray(v)) continue
								const n = swap(v)
								if (n !== v) (changed ??= {})[key] = n
							}
							if (changed) args[1] = { ...props, ...changed }
						}
					}
					return Reflect.apply(orig, this, args)
				}),
			)
		}
	},
	stop({ plugin: self }) {
		self.requireReload()
	},
	SettingsComponent,
})
