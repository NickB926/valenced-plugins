import { ToastActionCreators } from '@valenced/discord/actions'
import { Stores } from '@valenced/discord/flux'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { before, instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import { DefaultSettings, isSticker, status, stickerUrl } from './shared'
import type { Settings, Sticker } from './shared'

// Discord's StickerSendability: 0 SENDABLE, 1 SENDABLE_WITH_PREMIUM,
// 2 NONSENDABLE, 3 SENDABLE_WITH_BOOSTED_GUILD. The picker locks anything
// that isn't SENDABLE.
const SENDABLE = 0

type Fn = (...args: any[]) => any
type Catalog = { canUserUse: Fn; STICKERS_EVERYWHERE?: unknown }
type MessageActions = { sendMessage: Fn; sendStickers: Fn }

const store = (name: string) => (Stores as Record<string, any>)[name]

/** Props on picker rows/items that mean "locked". */
const LOCK_PROPS: Record<string, unknown> = {
	locked: false,
	isLocked: false,
	isPremiumLocked: false,
	isNitroLocked: false,
	disabled: false,
	unavailable: false,
	showLock: false,
	sendability: SENDABLE,
}

function unlockSticker(s: unknown) {
	return isSticker(s) ? { ...s, available: true } : s
}

/** Copy of picker props with every sticker unlocked and lock flags cleared. */
function unlockProps(props: any) {
	if (!props || typeof props !== 'object') return props
	const out = { ...props }
	if (Array.isArray(out.stickers)) out.stickers = out.stickers.map(unlockSticker)
	if (isSticker(out.sticker)) out.sticker = unlockSticker(out.sticker)
	for (const [k, v] of Object.entries(LOCK_PROPS)) if (k in out) out[k] = v
	return out
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage, logger }) {
		for (const k of Object.keys(status)) delete status[k]

		// Valenced switches a plugin off when it throws, so every patch is
		// guarded: one that can't be applied on this Discord version is skipped.
		const safe = (label: string, apply: () => void) => {
			try {
				apply()
				status[label] = 'on'
			} catch (e) {
				status[label] = `failed: ${e}`
				logger.warn(`[FreeStickers] skipped ${label}: ${e}`)
			}
		}

		/** Discord's original "has Nitro stickers-everywhere" check. */
		let canUseEverywhere: (() => boolean) | undefined

		/** Can this sticker really be sent here, without our patches? */
		const reallySendable = (sticker: Sticker, channel: any) => {
			if (sticker.pack_id) return true // Discord's own stickers: free for all
			if (!sticker.guild_id) return true
			if (sticker.guild_id === channel?.guild_id) return true
			try {
				return !!canUseEverywhere?.()
			} catch {
				return false
			}
		}

		/** Every function in a module whose name says it decides sendability/lock. */
		const patchSendabilityFns = (label: string, mod: any) => {
			if (!mod || typeof mod !== 'object') return
			for (const key of Object.keys(mod)) {
				if (typeof mod[key] !== 'function') continue
				if (/^getStickerSendability$|StickerSendability$/i.test(key))
					safe(`${label}.${key}`, () => cleanup(instead(mod, key, () => SENDABLE)))
				else if (/^(isSendableSticker|canUseSticker|isStickerSendable|canSendSticker)/i.test(key))
					safe(`${label}.${key}`, () => cleanup(instead(mod, key, () => true)))
				else if (/^(isStickerLocked|isLockedSticker|shouldShowStickerLock)/i.test(key))
					safe(`${label}.${key}`, () => cleanup(instead(mod, key, () => false)))
			}
		}

		cleanup(
			// 1. Nitro check: "can use stickers everywhere" is answered yes.
			getModules(
				withProps<Catalog>('canUserUse'),
				Catalog => {
					const orig = Catalog.canUserUse
					const user = () => store('UserStore')?.getCurrentUser?.()
					canUseEverywhere = () => orig.call(Catalog, Catalog.STICKERS_EVERYWHERE, user())
					safe('Nitro check', () =>
						cleanup(
							instead(Catalog, 'canUserUse', function (this: any, args: any[], o: Fn) {
								if (args[0] !== undefined && args[0] === this?.STICKERS_EVERYWHERE) return true
								return Reflect.apply(o, this, args)
							}),
						),
					)
				},
				{ max: 1 },
			),

			// 2. The sendability checks the picker uses to draw locks.
			getModules(withProps<any>('getStickerSendability'), m => patchSendabilityFns('sendability', m), {
				max: 3,
			}),
			getModuleWithImportedPath<any>('modules/stickers/StickersUtils.tsx', m =>
				patchSendabilityFns('StickersUtils', m),
			),
			getModuleWithImportedPath<any>('modules/stickers/StickerUtils.tsx', m =>
				patchSendabilityFns('StickerUtils', m),
			),

			// 3. Picker rows: mark stickers available and clear lock flags.
			...[
				'modules/stickers/native/StickerPickerListRow.tsx',
				'modules/stickers/native/StickerPickerListItem.tsx',
				'modules/stickers/native/StickerPickerSticker.tsx',
			].map(path =>
				getModuleWithImportedPath<any>(path, Row => {
					const name = path.split('/').pop()!.replace('.tsx', '')
					if (typeof Row?.default === 'function')
						safe(name, () => cleanup(before(Row, 'default', args => [unlockProps(args[0]), ...args.slice(1)])))
					else if (typeof Row?.default?.type === 'function')
						safe(name, () =>
							cleanup(before(Row.default, 'type', args => [unlockProps(args[0]), ...args.slice(1)])),
						)
				}),
			),

			// 4. Sending: a sticker Discord would refuse goes out as an image link.
			getModules(
				withProps<MessageActions>('sendMessage', 'sendStickers'),
				Actions =>
					safe('sending', () => {
						cleanup(
							instead(Actions, 'sendStickers', async function (this: unknown, args: any[], orig: Fn) {
								const [channelId, stickerIds, , extra] = args
								const channel = store('ChannelStore')?.getChannel?.(channelId)
								if (!channel || !Array.isArray(stickerIds)) return Reflect.apply(orig, this, args)

								const size = jsonStorage.cache?.size ?? DefaultSettings.size
								const keep: string[] = []
								const links: string[] = []
								for (const id of stickerIds) {
									const sticker: Sticker | undefined = store('StickersStore')?.getStickerById?.(id)
									if (!sticker || reallySendable(sticker, channel)) {
										keep.push(id)
										continue
									}
									const url = stickerUrl(sticker, size)
									if (url) links.push(url)
									else
										ToastActionCreators.open('nickb926.free-stickers.lottie', {
											text: `"${sticker.name}" is an animated Lottie sticker and can't be sent as a link`,
										})
								}

								let sent: unknown
								if (links.length)
									sent = await Actions.sendMessage(channelId, { content: links.join('\n') }, undefined, extra ?? {})
								if (keep.length) return Reflect.apply(orig, this, [channelId, keep, ...args.slice(2)])
								return sent
							}),
						)
					}),
				{ max: 1 },
			),
		)
	},
	SettingsComponent,
})
