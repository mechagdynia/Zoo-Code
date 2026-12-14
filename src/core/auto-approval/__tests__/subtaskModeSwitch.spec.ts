import type { ExtensionState } from "@roo-code/types"

import { checkAutoApproval } from ".."

// Issue 2906: a `newTask` delegation that names a mode must not be
// auto-approved on `alwaysAllowSubtasks` alone while mode-switch
// auto-approval is disabled. Same-mode delegation stays governed by
// `alwaysAllowSubtasks` only.
describe("newTask cross-mode delegation and mode-switch auto-approval", () => {
	const subtasksOnly: Pick<ExtensionState, "autoApprovalEnabled" | "alwaysAllowSubtasks" | "alwaysAllowModeSwitch"> =
		{
			autoApprovalEnabled: true,
			alwaysAllowSubtasks: true,
			alwaysAllowModeSwitch: false,
		}

	it("asks for a cross-mode newTask while mode-switch auto-approval is off", async () => {
		expect(
			await checkAutoApproval({
				state: subtasksOnly,
				ask: "tool",
				text: JSON.stringify({ tool: "newTask", mode: "💻 Code", fromMode: "❓ Ask" }),
				isProtected: true,
			}),
		).toEqual({ decision: "ask" })
	})

	it("approves a cross-mode newTask when both toggles are on", async () => {
		expect(
			await checkAutoApproval({
				state: { ...subtasksOnly, alwaysAllowModeSwitch: true },
				ask: "tool",
				text: JSON.stringify({ tool: "newTask", mode: "💻 Code", fromMode: "❓ Ask" }),
				isProtected: true,
			}),
		).toEqual({ decision: "approve" })
	})

	it("approves a same-mode newTask on subtasks auto-approval alone", async () => {
		expect(
			await checkAutoApproval({
				state: subtasksOnly,
				ask: "tool",
				text: JSON.stringify({ tool: "newTask", mode: "❓ Ask", fromMode: "❓ Ask" }),
				isProtected: true,
			}),
		).toEqual({ decision: "approve" })
	})

	it("still asks for a same-mode newTask when subtasks auto-approval is off", async () => {
		expect(
			await checkAutoApproval({
				state: { ...subtasksOnly, alwaysAllowSubtasks: false, alwaysAllowModeSwitch: true },
				ask: "tool",
				text: JSON.stringify({ tool: "newTask", mode: "❓ Ask", fromMode: "❓ Ask" }),
				isProtected: true,
			}),
		).toEqual({ decision: "ask" })
	})

	it("approves a finishTask on subtasks auto-approval alone (no mode involved)", async () => {
		expect(
			await checkAutoApproval({
				state: subtasksOnly,
				ask: "tool",
				text: JSON.stringify({ tool: "finishTask" }),
			}),
		).toEqual({ decision: "approve" })
	})
})
