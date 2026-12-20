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
		let version = 0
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
				const ids = new Set<string>()
				const take = (v: unknown) => {
					try {
						const list = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v) : []
						for (const g of list as any[]) {
							const id = typeof g === 'string' ? g : g?.id
							if (typeof id === 'string') ids.add(id)
						}
					} catch {}
				}
				take(Guilds?.getGuildIds?.())
				take(Guilds?.getGuilds?.())
				take(Guilds?.getGuildsArray?.())
				take(store('SortedGuildStore')?.getFlattenedGuildIds?.())
				take(store('SortedGuildStore')?.getGuildIds?.())
				const guildIds = [...ids]
				stats.guilds = guildIds.length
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
			for (const n of learned) {
				const clean = cleanName(n, s)
				if (clean !== n) {
					next.set(n, clean)
					next.set(`#${n}`, `#${clean}`)
				}
			}
			names = next
			version++
		}

		/** Channel records seen in props: learn their names (never modify them). */
		const learned = new Set<string>()
		const learn = (o: any) => {
			try {
				if (
					o &&
					typeof o === 'object' &&
					typeof o.name === 'string' &&
					typeof o.id === 'string' &&
					/^\d{15,}$/.test(o.id) &&
					typeof o.type === 'number' &&
					!learned.has(o.name)
				) {
					learned.add(o.name)
					const clean = cleanName(o.name, settings())
					if (clean !== o.name) {
						names.set(o.name, clean)
						names.set(`#${o.name}`, `#${clean}`)
						version++
					}
					stats.learned = learned.size
				}
			} catch {}
		}

		const markDirty = () => {
			dirty = true
		}
		cleanup(jsonStorage.subscribe(() => learned.clear()))
		for (const name of ['ChannelStore', 'GuildStore']) {
			const s = store(name)
			if (typeof s?.addChangeListener === 'function') {
				s.addChangeListener(markDirty)
				cleanup(() => s.removeChangeListener?.(markDirty))
			}
		}
		cleanup(jsonStorage.subscribe(markDirty))

		// Lists of row data (the channel list) get their names swapped inside, on
		// copies, cached per list so the same input always gives the same output.
		const listCache = new WeakMap<object, { version: number; out: unknown }>()
		const isWalkable = (o: any) =>
			o !== null &&
			typeof o === 'object' &&
			o.$$typeof === undefined &&
			!(o instanceof Date) &&
			!(o instanceof Map) &&
			!(o instanceof Set)

		const deep = (v: any, depth: number, budget: { n: number }): any => {
			if (typeof v === 'string') return names.get(v) ?? v
			if (depth > 4 || --budget.n < 0 || !isWalkable(v)) return v
			if (Array.isArray(v)) {
				let out: any[] | undefined
				for (let i = 0; i < v.length; i++) {
					const n = deep(v[i], depth + 1, budget)
					if (n !== v[i]) (out ??= v.slice())[i] = n
				}
				return out ?? v
			}
			let copy: any
			for (const key of Object.keys(v)) {
				if (key === 'style') continue
				let val: unknown
				try {
					val = v[key]
				} catch {
					continue
				}
				if (typeof val === 'function') continue
				const n = deep(val, depth + 1, budget)
				if (n !== val) {
					copy ??= Object.assign(Object.create(Object.getPrototypeOf(v)), v)
					copy[key] = n
				}
			}
			return copy ?? v
		}

		const swap = (v: unknown): unknown => {
			if (typeof v === 'string') return names.get(v) ?? v
			if (!Array.isArray(v) || !v.length) return v
			if (v.every(x => typeof x === 'string')) return deep(v, 0, { n: 50 })
			const hit = listCache.get(v)
			if (hit && hit.version === version) return hit.out
			const out = deep(v, 0, { n: 2000 })
			listCache.set(v, { version, out })
			return out
		}

		// Channel names are drawn as text children (and sometimes a `title`/`name`
		// prop). Swap only exact channel names, so message text is never touched.
		for (const method of ['jsx', 'jsxs'] as const) {
			cleanup(
				instead(ReactJSXRuntime as any, method, function (this: unknown, args: any[], orig: Fn) {
					const props = args[1]
					if (props && typeof props === 'object') {
						if (dirty && (Date.now() - builtAt > 2000 || !names.size)) rebuild()
						learn(props.channel)
						learn(props.thread)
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
