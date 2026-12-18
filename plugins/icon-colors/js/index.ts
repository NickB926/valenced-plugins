import { getAssetIdByName } from '@valenced/assets'
import { instead } from '@valenced/patcher'
import { ReactJSXRuntime } from '@valenced/react'
import SettingsComponent from './settings'
import { DefaultSettings, fetchIconColors } from './shared'
import type { Settings } from './shared'

type Fn = (...args: any[]) => any

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	async start({ cleanup, jsonStorage, logger }) {
		// Asset id → color. Discord draws icons (old asset names like "add" and
		// redesign ones like "AtIcon") as images whose `source` is the asset id.
		let byAsset = new Map<number, string>()

		const rebuild = (icons: Record<string, string> = {}) => {
			const next = new Map<number, string>()
			for (const [name, color] of Object.entries(icons)) {
				try {
					const id = getAssetIdByName(name)
					if (typeof id === 'number') next.set(id, color)
				} catch {}
			}
			byAsset = next
			logger.log(`[IconColors] ${next.size}/${Object.keys(icons).length} icons mapped`)
		}

		if (!jsonStorage.loaded) await jsonStorage.get()
		rebuild(jsonStorage.cache?.icons)
		cleanup(jsonStorage.subscribe(() => rebuild(jsonStorage.cache?.icons)))

		// Refresh from the link in the background, so theme updates come through.
		const url = jsonStorage.cache?.url
		if (url)
			fetchIconColors(url)
				.then(icons => jsonStorage.set({ icons, fetchedAt: Date.now() } as Partial<Settings>))
				.catch(e => logger.warn(`[IconColors] refresh failed: ${e}`))

		for (const method of ['jsx', 'jsxs'] as const) {
			cleanup(
				instead(ReactJSXRuntime as any, method, function (this: unknown, args: any[], orig: Fn) {
					const props = args[1]
					const source = props?.source
					if (typeof source === 'number' && byAsset.size) {
						const color = byAsset.get(source)
						if (color) args[1] = { ...props, style: [props.style, { tintColor: color }] }
					}
					return Reflect.apply(orig, this, args)
				}),
			)
		}
	},
	stop() {
		// Elements already on screen keep their tint until they redraw.
		this.requireReload()
	},
	SettingsComponent,
})
