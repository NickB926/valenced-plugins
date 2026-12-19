import { ToastActionCreators } from '@valenced/discord/actions'
import { Stores } from '@valenced/discord/flux'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { before, instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import { DefaultSettings, isSticker, stickerUrl } from './shared'
import type { Settings, Sticker } from './shared'

// Discord's StickerSendability: 0 SENDABLE, 1 SENDABLE_WITH_PREMIUM,
// 2 NONSENDABLE, 3 SENDABLE_WITH_BOOSTED_GUILD. The picker draws a lock for
// anything that isn't SENDABLE.
const SENDABLE = 0

type Fn = (...args: any[]) => any
type StickerUtils = { getStickerSendability: Fn; isSendableSticker?: Fn }
type MessageActions = { sendMessage: Fn; sendStickers: Fn }

const store = (name: string) => (Stores as Record<string, any>)[name]

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage, logger }) {
		// Valenced switches a plugin off when it throws, so every patch is
		// guarded: one that can't be applied on this Discord version is skipped.
		const safe = (label: string, apply: () => void) => {
			try {
				apply()
			} catch (e) {
				logger.warn(`[FreeStickers] skipped ${label}: ${e}`)
			}
		}

		/** Discord's own answer, from before our patch: can this sticker really be sent here? */
		let realSendability: ((sticker: Sticker, channel: unknown) => number) | undefined

		cleanup(
			// 1. The lock itself: every sticker reports as sendable.
			getModules(
				withProps<StickerUtils>('getStickerSendability'),
				Utils => {
					const orig = Utils.getStickerSendability
					realSendability = (sticker, channel) =>
						orig.call(Utils, sticker, store('UserStore')?.getCurrentUser?.(), channel)
					safe('sendability', () => cleanup(instead(Utils, 'getStickerSendability', () => SENDABLE)))
					if (typeof Utils.isSendableSticker === 'function')
						safe('isSendableSticker', () =>
							cleanup(instead(Utils as Required<StickerUtils>, 'isSendableSticker', () => true)),
						)
				},
				{ max: 1 },
			),

			// 2. Sending: a sticker Discord would refuse goes out as an image link.
			getModules(
				withProps<MessageActions>('sendMessage', 'sendStickers'),
				Actions => safe('sendStickers', () => {
					cleanup(
						instead(Actions, 'sendStickers', async function (this: unknown, args: any[], orig: Fn) {
							const [channelId, stickerIds, , extra] = args
							const channel = store('ChannelStore')?.getChannel?.(channelId)
							if (!channel || !Array.isArray(stickerIds) || !realSendability)
								return Reflect.apply(orig, this, args)

							const size = jsonStorage.cache?.size ?? DefaultSettings.size
							const keep: string[] = []
							const links: string[] = []
							for (const id of stickerIds) {
								const sticker: Sticker | undefined = store('StickersStore')?.getStickerById?.(id)
								let real = SENDABLE
								try {
									if (sticker) real = realSendability(sticker, channel)
								} catch {}
								if (!sticker || real === SENDABLE) {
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

			// 3. Picker rows: stickers from servers that lost boosts read `available`.
			getModuleWithImportedPath<{ default: (props: { stickers?: unknown[] }) => unknown }>(
				'modules/stickers/native/StickerPickerListRow.tsx',
				Row =>
					safe('picker row', () =>
						cleanup(
							before(Row, 'default', args => {
								const props = args[0]
								if (Array.isArray(props?.stickers))
									args[0] = {
										...props,
										stickers: props.stickers.map(s => (isSticker(s) ? { ...s, available: true } : s)),
									}
								return args
							}),
						),
					),
			),
		)
	},
	SettingsComponent,
})
