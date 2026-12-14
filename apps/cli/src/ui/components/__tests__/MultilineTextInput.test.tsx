/**
 * Tests for MultilineTextInput component
 * 
 * Focus: isForwardDeleteSequence classifier (issue #2840)
 */

import { describe, it, expect } from "vitest"
import { isForwardDeleteSequence } from "../MultilineTextInput.js"

describe("isForwardDeleteSequence", () => {
	describe("true forward-delete sequences (CSI Delete key family)", () => {
		it("recognizes ESC[3~ as forward delete", () => {
			expect(isForwardDeleteSequence("\x1b[3~")).toBe(true)
		})

		it("recognizes ESC[3;5~ as forward delete (Shift+Delete)", () => {
			expect(isForwardDeleteSequence("\x1b[3;5~")).toBe(true)
		})

		it("recognizes ESC[3$ as forward delete (rxvt variant)", () => {
			expect(isForwardDeleteSequence("\x1b[3$")).toBe(true)
		})

		it("recognizes ESC[3^ as forward delete (rxvt variant)", () => {
			expect(isForwardDeleteSequence("\x1b[3^")).toBe(true)
		})

		it("recognizes ESC O 5~ as forward delete (application mode)", () => {
			expect(isForwardDeleteSequence("\x1bO5~")).toBe(true)
		})
	})

	describe("backward-delete sequences (Backspace key)", () => {
		it("rejects bare \\x7f (Backspace on macOS terminals)", () => {
			expect(isForwardDeleteSequence("\x7f")).toBe(false)
		})

		it("rejects \\x1b\\x7f (Option+Backspace on macOS)", () => {
			expect(isForwardDeleteSequence("\x1b\x7f")).toBe(false)
		})

		it("rejects \\b (Backspace as ^H)", () => {
			expect(isForwardDeleteSequence("\b")).toBe(false)
		})
	})

	describe("non-delete input", () => {
		it("rejects printable characters", () => {
			expect(isForwardDeleteSequence("a")).toBe(false)
			expect(isForwardDeleteSequence(" ")).toBe(false)
			expect(isForwardDeleteSequence("\n")).toBe(false)
		})

		it("rejects other control sequences", () => {
			expect(isForwardDeleteSequence("\x1b[A")).toBe(false) // Up arrow
			expect(isForwardDeleteSequence("\x1b[B")).toBe(false) // Down arrow
			expect(isForwardDeleteSequence("\x03")).toBe(false) // Ctrl+C
		})

		it("rejects empty string", () => {
			expect(isForwardDeleteSequence("")).toBe(false)
		})
	})
})