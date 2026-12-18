import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { getModules } from '@valenced/modules/finders'
import { createFilterGenerator } from '@valenced/modules/finders/filters'
import { after, instead } from '@valenced/patcher'
import { cloneElement } from 'react'
import { React, ReactJSXRuntime } from '@valenced/react'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { Settings } from './shared'

const D = 'modules/chat_input/native/'
const PATHS = {
	rightActions: `${D}action_buttons/ChatInputRightActions.tsx`,
	actions: `${D}action_buttons/ChatInputActions.tsx`,
	sendButton: `${D}accessories/ChatInputSendButton.tsx`,
	giftButton: `${D}action_buttons/ChatInputActionButtonGift.tsx`,
	voiceButton: 'modules/voice_messages/native/components/VoiceMessageButton.tsx',
	typingSheet:
		'modules/custom_typing_indicator/native/openCustomTypingIndicatorAnnounceActionSheet.tsx',
	typingUtils: 'modules/custom_typing_indicator/CustomTypingIndicatorUtils.tsx',
}

const Nothing = () => null

// Finds a React.memo() component by the name of the function it wraps.
const withMemoName = createFilterGenerator<[name: string]>(
	([name], _id, exports: any) => typeof exports?.type === 'function' && exports.type.name === name,
	([name]) => `nickb926.hide-chat-buttons.memoName(${name})`,
)

const isEl = (n: any): n is { props: any } =>
	typeof n === 'object' && n !== null && n.$$typeof !== undefined && typeof n.props === 'object'

/**
 * The DM header's button row: of its pressable buttons, only call and video
 * take a `disabled` prop, and call comes first.
 */
function pruneDmHeader(root: any, hideCall: boolean, hideVideo: boolean) {
	if (!isEl(root) || !Array.isArray(root.props.children)) return root
	const kids: any[] = root.props.children
	const toggles = kids.filter(c => isEl(c) && typeof c.props.onPress === 'function' && 'disabled' in c.props)
	const drop = [hideCall && toggles[0], hideVideo && toggles[1]].filter(Boolean)
	if (!drop.length) return root
	const kept = kids.filter(c => !drop.includes(c))
	return kept.length ? cloneElement(root as any, undefined, ...kept) : root
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage, logger }) {
		const s = () => ({ ...DefaultSettings, ...jsonStorage.cache })

		// Components are filled in as Discord loads their modules.
		const C: Record<'rightActions' | 'actions' | 'sendButton' | 'giftButton' | 'voiceButton', unknown> = {
			rightActions: undefined,
			actions: undefined,
			sendButton: undefined,
			giftButton: undefined,
			voiceButton: undefined,
		}
		for (const key of Object.keys(C) as Array<keyof typeof C>) {
			cleanup(
				getModuleWithImportedPath<any>(PATHS[key], ns => {
					C[key] = ns?.default
				}),
			)
		}

		// React keeps using the component code it mounted with, so instead of patching
		// the buttons themselves, change the elements Discord creates on every redraw
		// (jsx calls): Discord's own code then leaves the buttons out.
		for (const method of ['jsx', 'jsxs'] as const) {
			cleanup(
				instead(ReactJSXRuntime as any, method, function (this: unknown, args: any[], orig: any) {
					const type = args[0]
					if (type) {
						const { gift, voice } = s()
						if (gift && (type === C.rightActions || type === C.actions)) {
							args[1] = { ...args[1], shouldShowGiftButton: false }
						} else if (voice && type === C.sendButton) {
							args[1] = { ...args[1], canSendVoiceMessage: false }
						} else if (
							(gift && type === C.giftButton) ||
							(voice && type === C.voiceButton)
						) {
							// Backup: a gift/mic button element still got created; swap it for an empty one.
							return React.createElement(Nothing, { key: args[2] ?? args[1]?.key })
						}
					}
					return Reflect.apply(orig, this, args)
				}),
			)
		}

		// Call / video buttons at the top of DMs.
		cleanup(
			getModules(withMemoName('PrivateChannelButtons'), (comp: any) =>
				cleanup(
					after(comp, 'type', (rendered: any) => {
						const { call, video } = s()
						if (!call && !video) return rendered
						try {
							return pruneDmHeader(rendered, call, video)
						} catch (e) {
							logger.warn(`[HideChatButtons] DM header: ${e}`)
							return rendered
						}
					}),
				),
			),
		)

		// Tapping the typing indicator opens this sheet; make the tap do nothing.
		cleanup(
			getModuleWithImportedPath<any>(PATHS.typingSheet, sheet => {
				if (typeof sheet?.openCustomTypingIndicatorAnnounceActionSheet !== 'function')
					return logger.warn('[HideChatButtons] typing sheet not found')
				cleanup(
					instead(sheet, 'openCustomTypingIndicatorAnnounceActionSheet', function (this: unknown, args: any[], orig: any) {
						return s().typing ? undefined : Reflect.apply(orig, this, args)
					}),
				)
			}),
			// No custom style for anyone: everyone gets the normal "is typing..." dots.
			getModuleWithImportedPath<any>(PATHS.typingUtils, utils => {
				if (typeof utils?.getViewableCustomTypingIndicatorConfig !== 'function')
					return logger.warn('[HideChatButtons] typing style not found')
				cleanup(
					instead(utils, 'getViewableCustomTypingIndicatorConfig', function (this: unknown, args: any[], orig: any) {
						return s().typing ? null : Reflect.apply(orig, this, args)
					}),
				)
			}),
		)
	},
	// Discord keeps what it already drew; a reload brings the buttons back.
	stop({ plugin: self }) {
		self.requireReload()
	},
	SettingsComponent,
})
