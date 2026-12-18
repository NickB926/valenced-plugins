import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { registerTheme } from '.'
import { DefaultSettings, fetchTheme, iconColors } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { Button, Stack, Text, TextInput } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({ api }: Props) {
	const storage = api.jsonStorage
	const s = { ...DefaultSettings, ...storage.use() }
	const [url, setUrl] = useState(s.url)
	const [status, setStatus] = useState('')
	const [busy, setBusy] = useState(false)
	const icons = Object.keys(iconColors(s.theme)).length

	const load = async () => {
		setBusy(true)
		setStatus('')
		try {
			const theme = await fetchTheme(url)
			await storage.set({ url: url.trim(), theme, fetchedAt: Date.now() }, true)
			const themes = (api as any).themes
			if (themes?.registerTheme) registerTheme(themes, url.trim(), theme)
			else api.plugin.requireReload()
			setStatus(
				`Loaded "${theme.name ?? 'theme'}". ${themes?.registerTheme ? '' : 'Restart Discord, then '}go to Settings → Valenced → Themes → Colors and pick it in the "Themes+ (Kettu)" section.`,
			)
		} catch (e) {
			setStatus(String(e instanceof Error ? e.message : e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<ScrollView keyboardShouldPersistTaps="handled">
			<Page>
				<Stack>
					<TextInput
						label="Theme link"
						placeholder="https://…/theme.json"
						defaultValue={s.url}
						onChange={(v: string) => setUrl(v)}
					/>
					<Button text={busy ? 'Loading…' : 'Load theme'} disabled={busy || !url.trim()} onPress={load} />
					{s.theme && (
						<Button
							variant="secondary"
							text="Remove theme"
							onPress={() => {
								storage.set({ ...DefaultSettings }, true)
								api.plugin.requireReload()
							}}
						/>
					)}
					<Text variant="body-sm/medium" color="text-muted">
						{status ||
							(s.theme
								? `"${s.theme.name ?? 'Theme'}" loaded, ${icons} icon colors active. Select it in Settings → Valenced → Themes → Colors ("Themes+ (Kettu)" section).`
								: 'Paste a Kettu/Vendetta theme link. Its colors and wallpaper appear as a theme you can pick; its Themes+ icon colors apply automatically.')}
					</Text>
				</Stack>
			</Page>
		</ScrollView>
	)
}
