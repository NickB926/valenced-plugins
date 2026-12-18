import { ToastActionCreators } from '@valenced/discord/actions'
import { Stores } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { ReactJSXRuntime } from '@valenced/react'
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
					cleanup(
						instead(Utils, 'getStickerSendability', () => SENDABLE),
						...(typeof Utils.isSendableSticker === 'function'
							? [instead(Utils as Required<StickerUtils>, 'isSendableSticker', () => true)]
							: []),
					)
					logger.log('[FreeStickers] sendability patched')
				},
				{ max: 1 },
			),

			// 2. Sending: a sticker Discord would refuse goes out as an image link.
			getModules(
				withProps<MessageActions>('sendMessage', 'sendStickers'),
				Actions => {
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
				},
				{ max: 1 },
			),
		)

		// 3. Backup for picker rows that read `available` (lost server boosts):
		// sticker props are marked available when Discord creates the element.
		for (const method of ['jsx', 'jsxs'] as const) {
			cleanup(
				instead(ReactJSXRuntime as any, method, function (this: unknown, args: any[], orig: Fn) {
					const props = args[1]
					if (props && typeof props === 'object') {
						if (isSticker(props.sticker) && props.sticker.available === false)
							args[1] = { ...props, sticker: { ...props.sticker, available: true } }
						else if (
							Array.isArray(props.stickers) &&
							props.stickers.some((s: unknown) => isSticker(s) && s.available === false)
						)
							args[1] = {
								...props,
								stickers: props.stickers.map((s: unknown) =>
									isSticker(s) ? { ...s, available: true } : s,
								),
							}
					}
					return Reflect.apply(orig, this, args)
				}),
			)
		}
	},
	SettingsComponent,
})
