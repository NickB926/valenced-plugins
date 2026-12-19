import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { DefaultSettings, SIZES, found, status } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { Button, TableRadioGroup, TableRadioRow, TableRowGroup, TableRow, Text } = Design as any

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({ api: { jsonStorage: storage } }: Props) {
	const { size } = { ...DefaultSettings, ...storage.use() }

	return (
		<ScrollView>
			<Page>
				{TableRadioGroup && TableRadioRow ? (
					<TableRadioGroup
						title="Size of locked stickers sent as links"
						value={String(size)}
						onChange={(v: string) => storage.set({ size: Number(v) })}
					>
						{SIZES.map(s => (
							<TableRadioRow key={s} label={`${s}px`} value={String(s)} />
						))}
					</TableRadioGroup>
				) : (
					<TableRowGroup title="Size of locked stickers sent as links">
						{SIZES.map(s => (
							<TableRow
								key={s}
								label={`${s}px${s === size ? '  ✓' : ''}`}
								onPress={() => storage.set({ size: s })}
							/>
						))}
					</TableRowGroup>
				)}
				<Text variant="body-sm/medium" color="text-muted">
					Stickers you can already use are sent normally. Others are posted as an image link, which shows as a picture in chat.
				</Text>
				<Button
					text="Copy report for Claude"
					onPress={() =>
						Clipboard.setString(
							JSON.stringify({ status, found: [...new Set(found)] }, null, 1),
						)
					}
				/>
				<TableRowGroup title="Status (screenshot this if stickers are still locked)">
					{Object.keys(status).length ? (
						Object.entries(status).map(([k, v]) => <TableRow key={k} label={`${v === 'on' ? '✅' : '❌'} ${k}`} subLabel={v === 'on' ? undefined : v} />)
					) : (
						<TableRow label="Nothing patched yet. Restart Discord with the plugin on." />
					)}
				</TableRowGroup>
			</Page>
		</ScrollView>
	)
}
