import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { DefaultSettings, hiddenQuests } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { TableRowGroup, TableSwitchRow, Text } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({ api: { jsonStorage: storage } }: Props) {
	const { gift, voice, typing, call, video, profileCall, quests } = { ...DefaultSettings, ...storage.use() }

	return (
		<ScrollView>
			<Page>
				<TableRowGroup>
					<TableSwitchRow
						label="Hide gift button"
						subLabel="The present icon next to the text box."
						value={gift}
						onValueChange={(gift: boolean) => storage.set({ gift })}
					/>
					<TableSwitchRow
						label="Hide microphone button"
						subLabel="The voice message button."
						value={voice}
						onValueChange={(voice: boolean) => storage.set({ voice })}
					/>
					<TableSwitchRow
						label="Hide custom typing indicators"
						subLabel="Everyone shows the normal typing dots, and tapping the typing indicator does nothing."
						value={typing}
						onValueChange={(typing: boolean) => storage.set({ typing })}
					/>
				</TableRowGroup>
				<TableRowGroup title="Top of DMs">
					<TableSwitchRow
						label="Hide call button"
						subLabel="The phone icon at the top of DMs and group DMs."
						value={call}
						onValueChange={(call: boolean) => storage.set({ call })}
					/>
					<TableSwitchRow
						label="Hide video call button"
						subLabel="The camera icon next to it."
						value={video}
						onValueChange={(video: boolean) => storage.set({ video })}
					/>
				</TableRowGroup>
				<TableRowGroup title="Promos">
					<TableSwitchRow
						label="Hide Quest banners"
						subLabel={`The "Get Reward!" Quest ads. Hidden so far: ${[...hiddenQuests].join(', ') || 'none'}`}
						value={quests}
						onValueChange={(quests: boolean) => storage.set({ quests })}
					/>
				</TableRowGroup>
				<TableRowGroup title="Profiles">
					<TableSwitchRow
						label="Hide call button"
						subLabel="The Call button next to Message on someone's profile."
						value={profileCall}
						onValueChange={(profileCall: boolean) => storage.set({ profileCall })}
					/>
				</TableRowGroup>
				<Text variant="body-sm/medium" color="text-muted">
					Changes show the next time the chat redraws (switch channels).
				</Text>
			</Page>
		</ScrollView>
	)
}
