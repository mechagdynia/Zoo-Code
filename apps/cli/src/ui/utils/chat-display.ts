/**
 * Utility functions for filtering chat messages in the CLI UI
 */

import type { TUIMessage } from "../types.js"

/**
 * Check if a message is renderable in the chat UI
 *
 * Filters out:
 * - Empty assistant bubbles (settled, non-partial, empty content)
 * - Empty-payload completion twins (ask/completion_result with empty content)
 *
 * Allows:
 * - Streaming messages (partial = true)
 * - Messages with actual content
 * - Non-assistant messages
 *
 * @param message - The TUI message to check
 * @returns true if the message should be rendered
 */
export function isRenderableChatMessage(message: TUIMessage): boolean {
	// Allow streaming messages (partial updates)
	if (message.partial) {
		return true
	}

	// Allow non-assistant messages (user, system, tool, thinking)
	if (message.role !== "assistant") {
		return true
	}

	// For assistant messages, filter out empty content
	// This catches both:
	// 1. Empty assistant bubbles with no content
	// 2. Empty-payload completion twins (ask|completion_result with "")
	if (!message.content || message.content.trim().length === 0) {
		return false
	}

	return true
}
