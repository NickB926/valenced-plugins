import { getAssetIdByName } from '@valenced/assets'
import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import { before } from '@valenced/patcher'
import { ReactNative } from '@valenced/react'
import { guildItems, userItems } from './urls'
import SettingsComponent from './settings'
import type { Item } from './urls'

const store = (name: string) => (Stores as Record<string, any>)[name]

/** Sheet names seen this session, for troubleshooting (shown in settings). */
export const seenSheets = new Set<string>()

function open(url: string) {
	try {
		ActionSheetActionCreators.hideActionSheet()
	} catch {}
	ReactNative.Linking.openURL(url).catch(() => {})
}

function rows(items: Item[]) {
	let icon: number | undefined
	try {
		icon = getAssetIdByName('ImageIcon') as number | undefined
	} catch {}
	return (
		<Design.ActionSheetRow.Group hasIcons>
			{items.map(item => (
				<Design.ActionSheetRow
					key={item.label}
					label={item.label}
					icon={icon ? <Design.ActionSheetRow.Icon source={icon} /> : undefined}
					onPress={() => open(item.url)}
				/>
			))}
		</Design.ActionSheetRow.Group>
	)
}

const GUILD_SHEET = /^(?!.*(Channel|Thread|Event|Member|User|Message)).*(Guild|Server)/i
const USER_SHEET = /(User|Profile|Member)/i

function guildSheetItems(props: any): Item[] {
	const guildId: string | undefined = props?.guildId ?? props?.guild?.id
	if (!guildId) return []
	return guildItems(props?.guild ?? store('GuildStore')?.getGuild?.(guildId))
}

function userSheetItems(props: any): Item[] {
	const userId: string | undefined = props?.userId ?? props?.user?.id
	if (!userId) return []
	const guildId: string | undefined = props?.guildId ?? props?.guild?.id
	const user = props?.user ?? store('UserStore')?.getUser?.(userId)
	const profile = store('UserProfileStore')?.getUserProfile?.(userId)
	const member = guildId ? store('GuildMemberStore')?.getMember?.(guildId, userId) : undefined
	return userItems(user, profile, member, guildId)
}

export default plugin({
	start({ cleanup, unscoped, logger }) {
		const patcher = (unscoped as any).ActionSheetPatcher
		if (!patcher?.registerActionSheetPatch) {
			logger.warn('[FullQualityImages] action sheet library missing')
			return
		}
		const add = (items: () => Item[]) => (tree: any[]) => {
			try {
				const list = items()
				if (list.length && Array.isArray(tree)) tree.unshift(rows(list))
			} catch (e) {
				logger.warn(`[FullQualityImages] ${e}`)
			}
		}
		cleanup(
			patcher.registerActionSheetPatch(GUILD_SHEET, (tree: any[], props: any) =>
				add(() => guildSheetItems(props))(tree),
			),
			patcher.registerActionSheetPatch(USER_SHEET, (tree: any[], props: any) =>
				add(() => userSheetItems(props))(tree),
			),
		)
		// Remember which menus open (shown in settings) to help add new ones.
		try {
			cleanup(
				before(ActionSheetActionCreators as any, 'openLazy', (args: any[]) => {
					if (typeof args[1] === 'string') seenSheets.add(args[1])
					return args
				}),
			)
		} catch {}
	},
	SettingsComponent,
})
