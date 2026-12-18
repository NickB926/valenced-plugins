import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { DEFAULT_DOMAIN, DefaultSettings } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { Text, TextInput } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({ api: { jsonStorage: storage } }: Props) {
	const { domain } = { ...DefaultSettings, ...storage.use() }

	return (
		<ScrollView keyboardShouldPersistTaps="handled">
			<Page>
				<TextInput
					label="Embed server address (optional)"
					placeholder={DEFAULT_DOMAIN}
					defaultValue={domain}
					onChange={(value: string) => storage.set({ domain: value })}
				/>
				<Text variant="body-sm/medium" color="text-muted">
					{`Leave empty to use ${DEFAULT_DOMAIN}. instagram.com links in messages you send are rewritten to it.`}
				</Text>
			</Page>
		</ScrollView>
	)
}
