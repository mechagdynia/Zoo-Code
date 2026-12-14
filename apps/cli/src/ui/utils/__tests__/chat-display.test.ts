import { describe, it, expect } from "vitest"
import { isRenderableChatMessage } from "../chat-display.js"
import type { TUIMessage } from "../../types.js"

describe("isRenderableChatMessage", () => {
	it("should allow streaming messages (partial = true)", () => {
		const message: TUIMessage = {
			id: "1",
			role: "assistant",
			content: "",
			partial: true,
		}
		expect(isRenderableChatMessage(message)).toBe(true)
	})

	it("should allow non-assistant messages with empty content", () => {
		const message: TUIMessage = {
			id: "1",
			role: "user",
			content: "",
		}
		expect(isRenderableChatMessage(message)).toBe(true)
	})

	it("should filter out empty assistant bubbles", () => {
		const message: TUIMessage = {
			id: "1",
			role: "assistant",
			content: "",
		}
		expect(isRenderableChatMessage(message)).toBe(false)
	})

	it("should filter out assistant messages with whitespace-only content", () => {
		const message: TUIMessage = {
			id: "1",
			role: "assistant",
			content: "   \n\t  ",
		}
		expect(isRenderableChatMessage(message)).toBe(false)
	})

	it("should allow assistant messages with actual content", () => {
		const message: TUIMessage = {
			id: "1",
			role: "assistant",
			content: "Hello, world!",
		}
		expect(isRenderableChatMessage(message)).toBe(true)
	})

	it("should filter out empty completion twins", () => {
		// Simulates ask|completion_result with empty payload
		const message: TUIMessage = {
			id: "1",
			role: "assistant",
			content: "",
			originalType: "completion_result",
			toolData: {
				tool: "completion_result",
				content: "",
			},
		}
		expect(isRenderableChatMessage(message)).toBe(false)
	})

	it("should allow system messages", () => {
		const message: TUIMessage = {
			id: "1",
			role: "system",
			content: "",
		}
		expect(isRenderableChatMessage(message)).toBe(true)
	})

	it("should allow tool messages", () => {
		const message: TUIMessage = {
			id: "1",
			role: "tool",
			content: "",
		}
		expect(isRenderableChatMessage(message)).toBe(true)
	})
})
