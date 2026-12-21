import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { seenSheets } from '.'

const { Text } = Design

export default function SettingsComponent() {
	return (
		<ScrollView>
			<Page>
				<Text variant="body-md/medium">
					Long-press a server (in the server list) or a user, then tap "View server icon", "View avatar", "View banner"… The image opens in full quality (4096px) in your browser, where you can zoom and save it.
				</Text>
				<Text variant="body-sm/medium" color="text-muted">
					{`Menus opened this session: ${[...seenSheets].join(', ') || 'none yet'}`}
				</Text>
			</Page>
		</ScrollView>
	)
}
