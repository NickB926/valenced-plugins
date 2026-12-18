import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { DefaultSettings, fetchIconColors } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { Button, Stack, Text, TextInput } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({ api: { jsonStorage: storage } }: Props) {
	const s = { ...DefaultSettings, ...storage.use() }
	const [url, setUrl] = useState(s.url)
	const [status, setStatus] = useState('')
	const [busy, setBusy] = useState(false)
	const count = Object.keys(s.icons).length

	const load = async () => {
		setBusy(true)
		setStatus('')
		try {
			const icons = await fetchIconColors(url)
			await storage.set({ url: url.trim(), icons, fetchedAt: Date.now() }, true)
			setStatus(`Loaded ${Object.keys(icons).length} icon colors. Restart Discord to see them everywhere.`)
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
					<Button text={busy ? 'Loading…' : 'Load icon colors'} disabled={busy || !url.trim()} onPress={load} />
					{count > 0 && (
						<Button
							variant="secondary"
							text="Remove icon colors"
							onPress={() => storage.set({ ...DefaultSettings }, true)}
						/>
					)}
					<Text variant="body-sm/medium" color="text-muted">
						{status ||
							(count
								? `${count} icon colors active from ${s.url}`
								: 'Paste the link of a theme made for Themes+ (Kettu/Vendetta). Its colors and background still go in Legacy Themes; this adds the icon colors.')}
					</Text>
				</Stack>
			</Page>
		</ScrollView>
	)
}
