import { getAssetIdByName } from '@valenced/assets'
import { instead } from '@valenced/patcher'
import { ReactJSXRuntime } from '@valenced/react'
import SettingsComponent from './settings'
import { DefaultSettings, GROUP, fetchTheme, iconColors, themeBackground, themeColors } from './shared'
import type { LegacyTheme, Settings } from './shared'

type Fn = (...args: any[]) => any

/** Registers the loaded theme in Valenced's theme picker (Themes API). */
export function registerTheme(themes: any, url: string, theme: LegacyTheme) {
	if (!themes?.registerTheme) return
	themes.registerTheme(GROUP, url, {
		name: theme.name ?? 'Themes+ theme',
		description:
			theme.description ?? theme.authors?.map(a => a.name).join(', ') ?? undefined,
		getColors: () => themeColors(theme),
		background: themeBackground(theme),
	})
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	async start(api) {
		const { cleanup, jsonStorage, logger } = api
		const themes = (api as any).themes
		themes?.registerGroup?.(GROUP, {
			name: 'Themes+ (Kettu)',
			description: 'Kettu/Vendetta themes loaded with Themes+ Loader',
		})

		if (!jsonStorage.loaded) await jsonStorage.get()
		const saved = jsonStorage.cache
		if (saved?.url && saved.theme) registerTheme(themes, saved.url, saved.theme)

		// Asset id → color. Discord draws icons (old asset names like "add" and
		// redesign ones like "AtIcon") as images whose `source` is the asset id.
		let byAsset = new Map<number, string>()
		const rebuild = () => {
			const icons = iconColors(jsonStorage.cache?.theme ?? null)
			const next = new Map<number, string>()
			for (const [name, color] of Object.entries(icons)) {
				try {
					const id = getAssetIdByName(name)
					if (typeof id === 'number') next.set(id, color)
				} catch {}
			}
			byAsset = next
			logger.log(`[Themes+] ${next.size}/${Object.keys(icons).length} icon colors mapped`)
		}
		rebuild()
		cleanup(jsonStorage.subscribe(rebuild))

		// Pick up changes the theme's author made since it was loaded.
		if (saved?.url)
			fetchTheme(saved.url)
				.then(theme => {
					if (JSON.stringify(theme) === JSON.stringify(saved.theme)) return
					registerTheme(themes, saved.url, theme)
					return jsonStorage.set({ theme, fetchedAt: Date.now() } as Partial<Settings>)
				})
				.catch(e => logger.warn(`[Themes+] refresh failed: ${e}`))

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
		this.requireReload()
	},
	SettingsComponent,
})
