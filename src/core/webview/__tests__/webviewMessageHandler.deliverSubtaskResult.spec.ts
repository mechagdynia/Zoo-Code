// npx vitest run src/core/webview/__tests__/webviewMessageHandler.deliverSubtaskResult.spec.ts

import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("../../../i18n", () => ({
	t: vi.fn((key: string) => key),
	changeLanguage: vi.fn(),
}))

vi.mock("vscode", () => ({
	window: { showErrorMessage: vi.fn(), showInformationMessage: vi.fn() },
	workspace: { workspaceFolders: undefined },
}))

import { webviewMessageHandler } from "../webviewMessageHandler"
import type { ClineProvider } from "../ClineProvider"

describe("webviewMessageHandler — deliverSubtaskResultToParent (issue 2923)", () => {
	let provider: {
		deliverSubtaskResultToParent: ReturnType<typeof vi.fn>
		log: (msg: string) => void
	}

	beforeEach(() => {
		vi.clearAllMocks()
		provider = {
			deliverSubtaskResultToParent: vi.fn().mockResolvedValue("delivered"),
			log: vi.fn(),
		}
	})

	it("calls provider.deliverSubtaskResultToParent for the current task", async () => {
		await webviewMessageHandler(provider as unknown as ClineProvider, {
			type: "deliverSubtaskResultToParent",
		})

		expect(provider.deliverSubtaskResultToParent).toHaveBeenCalledTimes(1)
	})

	it("catches and logs errors from deliverSubtaskResultToParent", async () => {
		const err = new Error("delivery failed")
		provider.deliverSubtaskResultToParent.mockRejectedValue(err)

		await webviewMessageHandler(provider as unknown as ClineProvider, {
			type: "deliverSubtaskResultToParent",
		})

		// Give the microtask queue a tick so the .catch() fires
		await new Promise((r) => setTimeout(r, 0))

		expect(provider.log).toHaveBeenCalledWith(expect.stringContaining("delivery failed"))
	})
})