/**
 * Tests for the clipboard copy utility (issue #2826).
 */

import { EventEmitter } from "events"

vi.mock("child_process", () => ({
	spawn: vi.fn(),
}))

import { spawn } from "child_process"

import { copyToClipboard } from "../clipboard.js"

const mockedSpawn = vi.mocked(spawn)

/** A fake child process: stdin collects writes, then emits close on end(). */
function createFakeChild(failWith?: "error" | "nonzero") {
	const child = new EventEmitter() as EventEmitter & {
		stdin: { written: string[]; end: (text: string) => void; on: (event: string, listener: () => void) => void }
		stdout: null
		stderr: null
	}
	const written: string[] = []
	// Minimal stdin stub: the utility only writes text and ends the stream.
	const stdin = {
		written,
		end(text: string) {
			written.push(text)
			// Simulate async completion after the write.
			setTimeout(() => {
				if (failWith === "error") {
					child.emit("error", new Error("spawn ENOENT"))
				} else if (failWith === "nonzero") {
					child.emit("close", 1)
				} else {
					child.emit("close", 0)
				}
			}, 0)
		},
		on: () => {},
	}
	child.stdin = stdin
	child.stdout = null
	child.stderr = null

	return { child, written }
}

describe("copyToClipboard", () => {
	afterEach(() => {
		vi.restoreAllMocks()
		mockedSpawn.mockReset()
	})

	it("writes text to stdin of the platform clipboard tool and resolves ok", async () => {
		const { child, written } = createFakeChild()
		mockedSpawn.mockReturnValueOnce(child as never)

		const result = await copyToClipboard("hello agent output")

		expect(result.ok).toBe(true)
		expect(written.join("")).toBe("hello agent output")
		expect(mockedSpawn).toHaveBeenCalledOnce()
	})

	it("falls back to the next tool when one is not found", async () => {
		// Number of tools registered for the current platform.
		const toolCount = process.platform === "darwin" ? 1 : process.platform === "win32" ? 1 : 3

		if (toolCount === 1) {
			// Single-tool platforms have nothing to fall back to.
			const { child } = createFakeChild("error")
			mockedSpawn.mockReturnValueOnce(child as never)
			const result = await copyToClipboard("text")
			expect(result.ok).toBe(false)
			expect(mockedSpawn).toHaveBeenCalledTimes(1)
			return
		}

		// Fail every tool except the last one; the last must succeed.
		const children = Array.from({ length: toolCount }, (_, i) =>
			createFakeChild(i === toolCount - 1 ? undefined : "error"),
		)
		for (const { child } of children) {
			mockedSpawn.mockReturnValueOnce(child as never)
		}

		const result = await copyToClipboard("text")

		expect(result.ok).toBe(true)
		expect(mockedSpawn).toHaveBeenCalledTimes(toolCount)
		expect(children[toolCount - 1]!.written.join("")).toBe("text")
	})

	it("reports failure when the tool exits non-zero", async () => {
		const { child } = createFakeChild("nonzero")
		mockedSpawn.mockReturnValueOnce(child as never)

		const result = await copyToClipboard("text")

		expect(result.ok).toBe(false)
		expect(result.error).toContain("exited with code")
	})

	it("resolves failure when spawn throws synchronously and no tools remain", async () => {
		mockedSpawn.mockImplementation(() => {
			throw new Error("ENOENT")
		})

		const result = await copyToClipboard("text")

		expect(result.ok).toBe(false)
		expect(result.error).toContain("no clipboard tool available")
	})
})