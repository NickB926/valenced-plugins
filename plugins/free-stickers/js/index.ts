import { ToastActionCreators } from '@valenced/discord/actions'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { ReactNative } from '@valenced/react'
import { Stores } from '@valenced/discord/flux'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { getModules } from '@valenced/modules/finders'
import { createFilterGenerator, withProps } from '@valenced/modules/finders/filters'
import { before, instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import { DefaultSettings, found, isSticker, status, stickerUrl } from './shared'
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

/** Same sticker with `available: true`, keeping Discord's record class and its methods. */
function unlockSticker(s: unknown) {
	if (!isSticker(s) || s.available !== false) return s
	const copy = Object.create(Object.getPrototypeOf(s))
	Object.assign(copy, s)
	copy.available = true
	return copy
}

/** Copy of picker props with every sticker unlocked and lock flags cleared. */
function unlockProps(props: any) {
	if (!props || typeof props !== 'object') return props
	const out = { ...props }
	if (
		Array.isArray(out.stickers) &&
		out.stickers.some((x: any) => isSticker(x) && x.available === false)
	)
		out.stickers = out.stickers.map(unlockSticker)
	if (isSticker(out.sticker)) out.sticker = unlockSticker(out.sticker)
	for (const [k, v] of Object.entries(LOCK_PROPS))
		if (k in out && typeof out[k] === typeof v) out[k] = v
	return out
}

/** What a sticker-related export should answer so nothing is locked, or undefined to leave it. */
function unlockedAnswer(key: string): unknown {
	if (!/sticker/i.test(key)) return undefined
	if (/Sendability$/i.test(key)) return SENDABLE
	if (/(Locked|Lock)$|^(is|should|show)\w*Lock/i.test(key)) return false
	if (/^(should|show)\w*(Upsell|Nitro|Premium)/i.test(key)) return false
	if (/^(is|can|has)\w*(Sendable|Send|Use|Access|Available)|Everywhere$|^isSendableSticker/i.test(key)) return true
	return undefined
}

/** Interesting for the report: sticker functions that sound like permission checks. */
const REPORT_RE = /sticker.*(sendab|lock|premium|nitro|canuse|use|avail|upsell|everywhere|permission)|(sendab|lock|premium|nitro|canuse|avail|upsell|everywhere|permission).*sticker/i

function safeKeys(m: unknown): string[] {
	try {
		return m && typeof m === 'object' ? Object.keys(m) : []
	} catch {
		return []
	}
}

/** Modules exporting at least one function whose name decides a sticker lock. */
const withStickerChecks = createFilterGenerator<[]>(
	(_args, _id, exports: any) =>
		safeKeys(exports).some(k => REPORT_RE.test(k) || unlockedAnswer(k) !== undefined),
	() => 'nickb926.free-stickers.stickerChecks',
)

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup: registerCleanup, jsonStorage, logger }) {
		// Valenced switches a plugin off (and saves that) if one of its cleanups
		// throws while Discord closes, and the error is lost with the app. So no
		// cleanup of ours may ever throw or reject.
		const cleanup = (...fns: Array<(() => unknown) | undefined | null>) =>
			registerCleanup(
				...fns.map(fn => () => {
					try {
						const r = typeof fn === 'function' ? fn() : undefined
						if (r && typeof (r as Promise<unknown>).then === 'function')
							return (r as Promise<unknown>).catch(() => {})
					} catch {}
				}),
			)
		for (const k of Object.keys(status)) delete status[k]
		found.length = 0

		// Diagnostics: once per session, copy what we saw to the clipboard
		// (the picker's props and Discord's sticker functions) and say so.
		let rowSample: unknown
		/** Report text: what we patched, Discord's sticker functions, a picker row sample. */
		const reportText = () =>
			JSON.stringify({ v: '1.3.3', status, found: [...new Set(found)], row: rowSample ?? null })
		const showReport = () => {
			const text = reportText()
			try {
				Clipboard.setString(text)
			} catch {}
			try {
				ReactNative.Alert.alert('Free Stickers report (copied)', text)
			} catch (e) {
				logger.warn(`[FreeStickers] report: ${e}`)
			}
		}
		const sampleRow = (props: any) => {
			if (rowSample || !props || typeof props !== 'object') return
			const first = Array.isArray(props.stickers) ? props.stickers[0] : props.sticker
			rowSample = {
				props: safeKeys(props),
				sticker: first && typeof first === 'object' ? safeKeys(first) : typeof first,
				available: first?.available,
			}
		}

		// Record an error without letting it reach Valenced (which would turn the plugin off).
		const report = (label: string, e: unknown) => {
			status[label] = `failed: ${e instanceof Error ? e.message : e}`
			logger.warn(`[FreeStickers] ${label}: ${e}`)
		}
		/** Wraps a finder callback so a throw inside it is recorded, not fatal. */
		const guard =
			<T>(label: string, fn: (m: T) => void) =>
			(m: T) => {
				try {
					fn(m)
				} catch (e) {
					report(label, e)
				}
			}

		// Valenced switches a plugin off when it throws, so every patch is
		// guarded: one that can't be applied on this Discord version is skipped.
		const safe = (label: string, apply: () => void) => {
			try {
				apply()
				status[label] = 'on'
			} catch (e) {
				report(label, e)
			}
		}

		try {
			/** Discord's original "has Nitro stickers-everywhere" check. */
			let canUseEverywhere: (() => boolean) | undefined

			/** Can this sticker really be sent here, without our patches? */
			const reallySendable = (sticker: Sticker, channel: any) => {
				if (sticker.pack_id) return true // Discord's own stickers: free for all
				if (!sticker.guild_id) return true
				// Server stickers only work in their own server without Nitro.
				// (Nitro checks are faked by us and Fake Nitro, so they can't be trusted here.)
				return sticker.guild_id === channel?.guild_id
			}

			/** Splits sticker ids into ones Discord accepts and image links for the rest. */
			const splitStickers = (channelId: string, ids: string[]) => {
				const channel = store('ChannelStore')?.getChannel?.(channelId)
				const size = jsonStorage.cache?.size ?? DefaultSettings.size
				const keep: string[] = []
				const links: string[] = []
				for (const id of ids) {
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
				return { keep, links }
			}

			/** Every function in a module whose name says it decides sendability/lock. */
			const patchSendabilityFns = (label: string, mod: any) => {
				if (!mod || typeof mod !== 'object') return
				for (const key of Object.keys(mod)) {
					let fn: unknown
					try {
						fn = mod[key]
					} catch {
						continue
					}
					if (typeof fn !== 'function') continue
					const answer = unlockedAnswer(key)
					if (REPORT_RE.test(key) || answer !== undefined)
						found.push(`${key}${answer === undefined ? '' : ` → ${answer}`}`)
					if (answer === undefined) continue
					// Locked-down exports (read-only) can't be patched; skip them quietly.
					const desc = Object.getOwnPropertyDescriptor(mod, key)
					if (desc && !desc.writable && !desc.configurable && !desc.set) {
						status[key] = 'skipped (read-only)'
						continue
					}
					safe(key, () => cleanup(instead(mod, key, () => answer)))
				}
			}

			cleanup(
				// 1. Nitro check: "can use stickers everywhere" is answered yes.
				getModules(
					withProps<Catalog>('canUserUse'),
					guard('Nitro check', (Catalog: Catalog) => {
						const orig = Catalog.canUserUse
						const user = () => store('UserStore')?.getCurrentUser?.()
						canUseEverywhere = () =>
							orig.call(Catalog, Catalog.STICKERS_EVERYWHERE, user())
						safe('Nitro check', () =>
							cleanup(
								instead(
									Catalog,
									'canUserUse',
									function (this: any, args: any[], o: Fn) {
										if (
											args[0] !== undefined &&
											args[0] === this?.STICKERS_EVERYWHERE
										)
											return true
										return Reflect.apply(o, this, args)
									},
								),
							),
						)
					}),
					{ max: 1 },
				),

				// 2. The sendability checks the picker uses to draw locks.
				getModules(
					withProps<any>('getStickerSendability'),
					guard('sendability', m => patchSendabilityFns('sendability', m)),
					{
						max: 3,
					},
				),
				// 2b. Scan: any module with sticker lock checks, whatever it's called.
				getModules(
					withStickerChecks(),
					guard('scan', m => patchSendabilityFns('scan', m)),
					{ max: 40 },
				),
				getModuleWithImportedPath<any>(
					'modules/stickers/StickersUtils.tsx',
					guard('StickersUtils', m => patchSendabilityFns('StickersUtils', m)),
				),

				// 3. Picker rows: mark stickers available and clear lock flags.
				...['modules/stickers/native/StickerPickerListRow.tsx'].map(path =>
					getModuleWithImportedPath<any>(
						path,
						guard(path, (Row: any) => {
							const name = path.split('/').pop()!.replace('.tsx', '')
							if (typeof Row?.default === 'function')
								safe(name, () =>
									cleanup(
										before(Row, 'default', args => [
											(sampleRow(args[0]), unlockProps(args[0])),
											...args.slice(1),
										]),
									),
								)
							else if (typeof Row?.default?.type === 'function')
								safe(name, () =>
									cleanup(
										before(Row.default, 'type', args => [
											(sampleRow(args[0]), unlockProps(args[0])),
											...args.slice(1),
										]),
									),
								)
						}),
					),
				),

				// 4. Sending: a sticker Discord would refuse goes out as an image link.
				getModules(
					withProps<MessageActions>('sendMessage', 'sendStickers'),
					guard('sending', (Actions: MessageActions) =>
						safe('sending', () => {
							const origSendMessage: Fn | undefined = Actions.sendMessage
							cleanup(
								// Typing "fsreport" shows the diagnostic report instead of sending.
								instead(Actions, 'sendMessage', async function (this: unknown, args: any[], orig: Fn) {
									const [channelId, msg, , extra] = args
									const content = typeof msg === 'string' ? msg : msg?.content
									if (typeof content === 'string' && content.trim().toLowerCase() === 'fsreport') {
										showReport()
										return
									}

									// Stickers can also ride along on a normal message.
									const holder =
										Array.isArray(extra?.stickerIds) ? [extra, 'stickerIds']
										: Array.isArray(msg?.sticker_ids) ? [msg, 'sticker_ids']
										: Array.isArray(msg?.stickerIds) ? [msg, 'stickerIds']
										: null
									if (!holder || !holder[0][holder[1]].length) return Reflect.apply(orig, this, args)

									status['last send'] = `sendMessage.${holder[1]}`
									const { keep, links } = splitStickers(channelId, holder[0][holder[1]])
									if (!links.length) return Reflect.apply(orig, this, args)

									const next = [...args]
									const copy = { ...holder[0], [holder[1]]: keep }
									if (holder[0] === extra) next[3] = copy
									else next[1] = copy
									const text = [typeof content === 'string' ? content.trim() : '', ...links].filter(Boolean).join('\n')
									next[1] = typeof next[1] === 'string' ? text : { ...next[1], content: text }
									return Reflect.apply(orig, this, next)
								}),
							)
							cleanup(
								instead(
									Actions,
									'sendStickers',
									async function (this: unknown, args: any[], orig: Fn) {
										const [channelId, stickerIds, , extra] = args
										if (!Array.isArray(stickerIds)) return Reflect.apply(orig, this, args)
										status['last send'] = 'sendStickers'
										const { keep, links } = splitStickers(channelId, stickerIds)

										let sent: unknown
										if (links.length)
											sent = await Reflect.apply(origSendMessage ?? Actions.sendMessage, Actions, [
												channelId,
												{ content: links.join('\n') },
												undefined,
												extra ?? {},
											])
										if (keep.length)
											return Reflect.apply(orig, this, [
												channelId,
												keep,
												...args.slice(2),
											])
										return sent
									},
								),
							)
						}),
					),
					{ max: 1 },
				),
			)
		} catch (e) {
			report('start', e)
		}
	},
	SettingsComponent,
})
