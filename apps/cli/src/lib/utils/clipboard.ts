/**
 * Cross-platform clipboard text copy (issue #2826).
 *
 * The TUI renders inside a live Ink frame with continuous repaints, so
 * terminal text selection cannot survive streaming output. This module
 * provides a programmatic copy path used by the Ctrl+O shortcut so users can
 * copy agent responses without selecting terminal text.
 */

import { spawn } from "child_process"

export interface ClipboardResult {
	/** Whether the copy succeeded. */
	ok: boolean
	/** The tool that was used (for diagnostics/toasts). */
	tool?: string
	/** Error message when the copy failed. */
	error?: string
}

/**
 * Clipboard tools per platform, in preference order.
 * Windows uses PowerShell's Set-Clipboard via clip.exe fallback is unreliable
 * for unicode, so prefer Get-Clipboard's counterpart Set-Clipboard.
 */
function clipboardToolsForPlatform(platform: NodeJS.Platform): { tool: string; args: string[] }[] {
	switch (platform) {
		case "darwin":
			return [{ tool: "pbcopy", args: [] }]
		case "win32":
			// Set-Clipboard reads stdin; -NoNewline avoids appending a newline.
			return [{ tool: "powershell", args: ["-NoProfile", "-Command", "[Console]::InputEncoding=[Text.UTF8Encoding]::UTF8; $input | Set-Clipboard -NoNewline" ] }]
		default:
			// Try Wayland first, then X11 selections. wl-copy/pbcopy-style tools
			// read from stdin when given no file arguments.
			return [
				{ tool: "wl-copy", args: [] },
				{ tool: "xclip", args: ["-selection", "clipboard"] },
				{ tool: "xsel", args: ["--clipboard", "--input"] },
			]
	}
}

/**
 * Copy text to the system clipboard. Resolves with ok=false when no clipboard
 * tool is available or the tool fails; never throws.
 */
export function copyToClipboard(text: string): Promise<ClipboardResult> {
	return new Promise((resolve) => {
		const tools = clipboardToolsForPlatform(process.platform)
		tryCopyWithTools(tools, 0, text, resolve)
	})
}

function tryCopyWithTools(
	tools: { tool: string; args: string[] }[],
	index: number,
	text: string,
	resolve: (result: ClipboardResult) => void,
): void {
	if (index >= tools.length) {
		resolve({
			ok: false,
			error: "no clipboard tool available (tried pbcopy/wl-copy/xclip/xsel/PowerShell Set-Clipboard)",
		})
		return
	}

	const current = tools[index]

	if (!current) {
		resolve({
			ok: false,
			error: "no clipboard tool available (tried pbcopy/wl-copy/xclip/xsel/PowerShell Set-Clipboard)",
		})
		return
	}

	const { tool, args } = current

	let child
	try {
		child = spawn(tool, args, { stdio: ["pipe", "ignore", "ignore"] })
	} catch {
		tryCopyWithTools(tools, index + 1, text, resolve)
		return
	}

	let settled = false
	const finish = (result: ClipboardResult) => {
		if (settled) return
		settled = true
		resolve(result)
	}

	child.on("error", () => {
		// Tool not found — try the next one, but never after this child has
		// already reported a final outcome (close). Without this guard a late
		// error event could trigger a duplicate spawn attempt.
		if (settled) return
		tryCopyWithTools(tools, index + 1, text, resolve)
	})

	child.on("close", (code) => {
		if (code === 0) {
			finish({ ok: true, tool })
		} else {
			finish({ ok: false, tool, error: `${tool} exited with code ${code}` })
		}
	})

	// A stdin error (e.g. EPIPE when the tool exits early) is not a spawn
	// failure — the close handler reports the outcome. Swallow it here so it
	// doesn't surface as an unhandled error event.
	child.stdin.on("error", () => {})

	child.stdin.end(text)
}