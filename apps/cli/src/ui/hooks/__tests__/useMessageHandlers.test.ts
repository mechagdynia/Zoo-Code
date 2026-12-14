/**
 * Tests for the apiConfiguration message handling (issue #2822).
 *
 * The extension reports the full active provider profile via an
 * "apiConfiguration" message; the CLI store must adopt it so the header can
 * display the real active model instead of the CLI option defaults.
 */

import { providerIdentifiers, type ExtensionMessage } from "@roo-code/types"

import { useCLIStore } from "../../store.js"
import { applyApiConfigurationMessage } from "../useMessageHandlers.js"

describe("applyApiConfigurationMessage (issue #2822)", () => {
	beforeEach(() => {
		useCLIStore.getState().reset()
	})

	it("stores the extension-reported api configuration", () => {
		expect(useCLIStore.getState().apiConfiguration).toBeNull()

		const handled = applyApiConfigurationMessage(
			{
				type: "apiConfiguration",
				apiConfiguration: {
					apiProvider: providerIdentifiers.openrouter,
					openRouterModelId: "anthropic/claude-opus-4.6",
				},
			} as ExtensionMessage,
			useCLIStore.getState().setApiConfiguration,
		)

		expect(handled).toBe(true)
		expect(useCLIStore.getState().apiConfiguration).toEqual({
			apiProvider: providerIdentifiers.openrouter,
			openRouterModelId: "anthropic/claude-opus-4.6",
		})
	})

	it("clears the api configuration when the message has no payload", () => {
		useCLIStore.getState().setApiConfiguration({ apiProvider: providerIdentifiers.openrouter })

		const handled = applyApiConfigurationMessage(
			{ type: "apiConfiguration" } as ExtensionMessage,
			useCLIStore.getState().setApiConfiguration,
		)

		expect(handled).toBe(true)
		expect(useCLIStore.getState().apiConfiguration).toBeNull()
	})

	it("ignores unrelated message types", () => {
		useCLIStore.getState().setApiConfiguration({ apiProvider: providerIdentifiers.openrouter })

		const handled = applyApiConfigurationMessage(
			{ type: "routerModels" } as ExtensionMessage,
			useCLIStore.getState().setApiConfiguration,
		)

		expect(handled).toBe(false)
		expect(useCLIStore.getState().apiConfiguration).toEqual({ apiProvider: providerIdentifiers.openrouter })
	})
})