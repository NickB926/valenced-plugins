import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { cleanName, DefaultSettings, stats } from './clean'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './clean'

const { TableRowGroup, TableSwitchRow, Text } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

const EXAMPLES = ['💬・𝓰𝓮𝓷𝓮𝓻𝓪𝓵', '┃🎮┃ｇａｍｉｎｇ', '꒰📢꒱ᴀɴɴᴏᴜɴᴄᴇᴍᴇɴᴛs', '🅼🅴🅼🅴🆂']

export default function SettingsComponent({ api: { jsonStorage: storage } }: Props) {
	const s = { ...DefaultSettings, ...storage.use() }

	return (
		<ScrollView>
			<Page>
				<TableRowGroup>
					<TableSwitchRow
						label="Normal font"
						subLabel="Fancy letters like 𝓰𝓮𝓷, ｇｅｎ, ɢᴇɴ and 🅖🅔🅝 show as plain text."
						value={s.fonts}
						onValueChange={(fonts: boolean) => storage.set({ fonts })}
					/>
					<TableSwitchRow
						label="Remove emojis"
						subLabel="Also removes decorations like ・ ┃ ꒰꒱ ⋆ from names."
						value={s.emojis}
						onValueChange={(emojis: boolean) => storage.set({ emojis })}
					/>
				</TableRowGroup>
				<Text variant="body-sm/medium" color="text-muted">
					{EXAMPLES.map(e => `${e}  →  ${cleanName(e, s)}`).join('\n')}
				</Text>
				<Text variant="body-sm/medium" color="text-muted">
					{`Servers: ${stats.guilds} · channels from data: ${stats.found} (${stats.changed} cleaned) via ${stats.source || 'nothing'} · seen on screen: ${stats.learned}`}
				</Text>
				<Text variant="body-sm/medium" color="text-muted">
					Only changes what you see; real channel names stay the same. Switch channels or servers if a name hasn't updated yet.
				</Text>
			</Page>
		</ScrollView>
	)
}
