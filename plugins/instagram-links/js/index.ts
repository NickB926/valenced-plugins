import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import { DefaultSettings, fix } from './shared'
import type { Settings } from './shared'

interface MessageActions {
	sendMessage: (...args: any[]) => any
	editMessage: (...args: any[]) => any
}

/**
 * Rewrite the message content argument. Discord passes a message object
 * ({ content }) on most versions, and a plain string on some.
 */
function rewrite(args: any[], index: number, domain: unknown) {
	const msg = args[index]
	if (typeof msg === 'string') args[index] = fix(msg, domain)
	else if (msg && typeof msg.content === 'string')
		msg.content = fix(msg.content, domain)
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage }) {
		const domain = () => jsonStorage.cache?.domain

		cleanup(
			getModules(
				withProps<MessageActions>('sendMessage', 'editMessage'),
				MessageActions => {
					cleanup(
						// sendMessage(channelId, message, ...)
						instead(MessageActions, 'sendMessage', function (args, orig) {
							rewrite(args, 1, domain())
							return Reflect.apply(orig, this, args)
						}),
						// editMessage(channelId, messageId, message)
						instead(MessageActions, 'editMessage', function (args, orig) {
							rewrite(args, 2, domain())
							return Reflect.apply(orig, this, args)
						}),
					)
				},
				{ max: 1 },
			),
		)
	},
	SettingsComponent,
})
