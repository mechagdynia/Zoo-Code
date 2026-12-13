// npx vitest run core/tools/__tests__/applyPatchTool.execute.spec.ts

import type { MockedFunction } from "vitest"

import { fileExistsAtPath } from "../../../utils/fs"
import { isPathOutsideWorkspace } from "../../../utils/pathUtils"
import { checkAutoApproval } from "../../auto-approval"
import type { Task } from "../../task/Task"
import { ApplyPatchTool } from "../ApplyPatchTool"

vi.mock("fs/promises", () => ({
	default: {
		readFile: vi.fn().mockResolvedValue("original file content\n"),
		unlink: vi.fn().mockResolvedValue(undefined),
		writeFile: vi.fn().mockResolvedValue(undefined),
		mkdir: vi.fn().mockResolvedValue(undefined),
	},
}))

vi.mock("../../../utils/fs", () => ({
	fileExistsAtPath: vi.fn().mockResolvedValue(true),
}))

vi.mock("../../../utils/pathUtils", () => ({
	isPathOutsideWorkspace: vi.fn().mockReturnValue(false),
}))

describe("ApplyPatchTool.execute - delete file success path", () => {
	const mockedFileExistsAtPath = fileExistsAtPath as MockedFunction<typeof fileExistsAtPath>
	const mockedIsPathOutsideWorkspace = isPathOutsideWorkspace as MockedFunction<typeof isPathOutsideWorkspace>

	let tool: ApplyPatchTool
	let mockTask: Pick<
		Task,
		| "cwd"
		| "consecutiveMistakeCount"
		| "recordToolUsage"
		| "recordToolError"
		| "rooIgnoreController"
		| "rooProtectedController"
		| "say"
		| "processQueuedMessages"
		| "didEditFile"
	> &
		Partial<Pick<Task, "diffViewProvider" | "fileContextTracker" | "providerRef">>
	let mockAskApproval: MockedFunction<(...args: unknown[]) => Promise<boolean>>
	let mockHandleError: MockedFunction<(...args: unknown[]) => Promise<void>>
	let mockPushToolResult: MockedFunction<(...args: unknown[]) => void>

	beforeEach(() => {
		vi.clearAllMocks()

		mockedFileExistsAtPath.mockResolvedValue(true)
		mockedIsPathOutsideWorkspace.mockReturnValue(false)

		mockTask = {
			cwd: "/workspace/project",
			consecutiveMistakeCount: 0,
			recordToolUsage: vi.fn(),
			recordToolError: vi.fn(),
			rooIgnoreController: {
				validateAccess: vi.fn().mockReturnValue(true),
			} as unknown as Task["rooIgnoreController"],
			rooProtectedController: {
				isWriteProtected: vi.fn().mockReturnValue(false),
			} as unknown as Task["rooProtectedController"],
			say: vi.fn().mockResolvedValue(undefined),
			processQueuedMessages: vi.fn(),
			didEditFile: false,
			providerRef: {
				deref: vi.fn().mockReturnValue({
					getState: vi.fn().mockResolvedValue({
						diagnosticsEnabled: true,
						writeDelayMs: 1000,
						experiments: {},
					}),
				}),
			} as unknown as Task["providerRef"],
			diffViewProvider: {
				editType: undefined,
				isEditing: false,
				originalContent: "",
				open: vi.fn().mockResolvedValue(undefined),
				update: vi.fn().mockResolvedValue(undefined),
				reset: vi.fn().mockResolvedValue(undefined),
				revertChanges: vi.fn().mockResolvedValue(undefined),
				saveChanges: vi.fn().mockResolvedValue({
					newProblemsMessage: "",
					userEdits: null,
					finalContent: "final content",
				}),
				saveDirectly: vi.fn().mockResolvedValue(undefined),
				scrollToFirstDiff: vi.fn(),
				pushToolWriteResult: vi.fn().mockResolvedValue("Tool result message"),
			} as unknown as Task["diffViewProvider"],
			fileContextTracker: {
				trackFileContext: vi.fn().mockResolvedValue(undefined),
			} as unknown as Task["fileContextTracker"],
		}

		mockAskApproval = vi.fn().mockResolvedValue(true)
		mockHandleError = vi.fn().mockResolvedValue(undefined)
		mockPushToolResult = vi.fn()

		tool = new ApplyPatchTool()
	})

	it("deletes the file and records no local tool usage on success", async () => {
		const patch = `*** Begin Patch
*** Delete File: src/obsolete.ts
*** End Patch`

		await tool.execute({ patch }, mockTask as Task, {
			askApproval: mockAskApproval,
			handleError: mockHandleError,
			pushToolResult: mockPushToolResult,
			toolCallId: "test-tool-call-id",
		})

		expect(mockAskApproval).toHaveBeenCalled()
		expect(mockPushToolResult).toHaveBeenCalledWith(expect.stringContaining("Successfully deleted"))
		expect(mockTask.didEditFile).toBe(true)
		expect(mockHandleError).not.toHaveBeenCalled()

		// Usage is recorded once at the central presentAssistantMessage
		// attribution point, not locally by the handler.
		expect(mockTask.recordToolUsage).not.toHaveBeenCalled()
		expect(mockTask.recordToolError).not.toHaveBeenCalled()
	})
})

describe("ApplyPatchTool.execute - update file with Move to (issue 2904)", () => {
	const movePatch = [
		"*** Begin Patch",
		"*** Update File: drafts/note.md",
		"*** Move to: src/app.ts",
		"@@",
		"-original file content",
		"+new content",
		"*** End Patch",
	].join("\n")

	let tool: ApplyPatchTool
	let mockTask: Record<string, unknown> & {
		rooProtectedController: { isWriteProtected: MockedFunction<(p: string) => boolean> }
		rooIgnoreController: { validateAccess: MockedFunction<(p: string) => boolean> }
	}
	let mockAskApproval: MockedFunction<(...args: unknown[]) => Promise<boolean>>
	let mockHandleError: MockedFunction<(...args: unknown[]) => Promise<void>>
	let mockPushToolResult: MockedFunction<(...args: unknown[]) => void>

	beforeEach(() => {
		vi.clearAllMocks()

		;(fileExistsAtPath as MockedFunction<typeof fileExistsAtPath>).mockResolvedValue(true)
		;(isPathOutsideWorkspace as MockedFunction<typeof isPathOutsideWorkspace>).mockReturnValue(false)

		mockTask = {
			cwd: "/workspace/project",
			consecutiveMistakeCount: 0,
			recordToolUsage: vi.fn(),
			recordToolError: vi.fn(),
			rooIgnoreController: {
				validateAccess: vi.fn().mockReturnValue(true),
			},
			rooProtectedController: {
				isWriteProtected: vi.fn().mockReturnValue(false),
			},
			say: vi.fn().mockResolvedValue(undefined),
			processQueuedMessages: vi.fn(),
			didEditFile: false,
			providerRef: {
				deref: vi.fn().mockReturnValue({
					getState: vi.fn().mockResolvedValue({
						diagnosticsEnabled: true,
						writeDelayMs: 1000,
						experiments: {},
					}),
				}),
			},
			diffViewProvider: {
				editType: undefined,
				isEditing: false,
				originalContent: "",
				open: vi.fn().mockResolvedValue(undefined),
				update: vi.fn().mockResolvedValue(undefined),
				reset: vi.fn().mockResolvedValue(undefined),
				revertChanges: vi.fn().mockResolvedValue(undefined),
				saveChanges: vi.fn().mockResolvedValue({
					newProblemsMessage: "",
					userEdits: null,
					finalContent: "final content",
				}),
				saveDirectly: vi.fn().mockResolvedValue(undefined),
				scrollToFirstDiff: vi.fn(),
				pushToolWriteResult: vi.fn().mockResolvedValue("Tool result message"),
			},
			fileContextTracker: {
				trackFileContext: vi.fn().mockResolvedValue(undefined),
			},
		}

		mockAskApproval = vi.fn().mockResolvedValue(true)
		mockHandleError = vi.fn().mockResolvedValue(undefined)
		mockPushToolResult = vi.fn()

		tool = new ApplyPatchTool()
	})

	const executeMovePatch = () =>
		tool.execute({ patch: movePatch }, mockTask as unknown as Task, {
			askApproval: mockAskApproval,
			handleError: mockHandleError,
			pushToolResult: mockPushToolResult,
			toolCallId: "test-tool-call-id",
		})

	it("names both the source and the move destination in the approval message", async () => {
		await executeMovePatch()

		expect(mockAskApproval).toHaveBeenCalled()
		const [type, text, , , autoApprovalContext] = mockAskApproval.mock.calls[0] as [
			string,
			string,
			undefined,
			boolean,
			{ fileTargets?: { absolutePath: string; isOutsideWorkspace: boolean }[] },
		]
		expect(type).toBe("tool")

		// The approval message itself must name both paths.
		const message = JSON.parse(text)
		expect(message.path).toContain("drafts/note.md")
		expect(message.movePath).toBe("src/app.ts")
		expect(message.content).toContain("src/app.ts")

		// The source stays the file target the auto-approval allowlist judges;
		// the destination is validated before approval and named in the message.
		const absolutePaths = (autoApprovalContext?.fileTargets ?? []).map((target) => target.absolutePath)
		expect(absolutePaths).toContain("/workspace/project/drafts/note.md")
	})

	it("asks when only the destination is write-protected", async () => {
		mockTask.rooProtectedController.isWriteProtected.mockImplementation((p: string) => p.includes("src/app.ts"))
		mockAskApproval.mockResolvedValue(false)

		await executeMovePatch()

		expect(mockAskApproval).toHaveBeenCalled()
		const [, , , forceApproval] = mockAskApproval.mock.calls[0] as [string, string, undefined, boolean]
		// A protected destination must force manual approval.
		expect(forceApproval).toBe(true)
	})

	it("rejects a move to an ignored destination before asking for approval", async () => {
		mockTask.rooIgnoreController.validateAccess.mockImplementation((p: string) => !p.includes("src/app.ts"))

		await executeMovePatch()

		expect(mockAskApproval).not.toHaveBeenCalled()
		expect(mockPushToolResult).toHaveBeenCalledWith(expect.stringContaining("src/app.ts"))
		// No write to the destination happened.
		const fs = await import("fs/promises")
		expect(fs.default.writeFile).not.toHaveBeenCalled()
	})

	it("auto-approves when both paths are covered by allowedWriteFiles", async () => {
		await executeMovePatch()

		const [, text, , , autoApprovalContext] = mockAskApproval.mock.calls[0] as [
			string,
			string,
			undefined,
			boolean,
			{ fileTargets?: { absolutePath: string; isOutsideWorkspace: boolean }[] },
		]

		const decision = await checkAutoApproval({
			state: {
				autoApprovalEnabled: true,
				alwaysAllowWrite: false,
				alwaysAllowWriteOutsideWorkspace: false,
				alwaysAllowWriteProtected: false,
				allowedWriteFiles: ["drafts/**", "src/**"],
			},
			cwd: "/workspace/project",
			ask: "tool",
			text,
			fileTargets: autoApprovalContext?.fileTargets,
		})
		expect(decision).toEqual({ decision: "approve" })
	})

	it("asks when only the source path is covered by allowedWriteFiles", async () => {
		// The move destination is write-protected, which forces manual approval
		// even though the source allowlist pattern matches (issue 2904).
		mockTask.rooProtectedController.isWriteProtected.mockImplementation((p: string) => p.includes("src/app.ts"))

		await executeMovePatch()

		const [, text, , forceApproval, autoApprovalContext] = mockAskApproval.mock.calls[0] as [
			string,
			string,
			undefined,
			boolean,
			{ fileTargets?: { absolutePath: string; isOutsideWorkspace: boolean }[] },
		]

		// Task.ask forwards the forced-approval flag to checkAutoApproval.
		const decision = await checkAutoApproval({
			state: {
				autoApprovalEnabled: true,
				alwaysAllowWrite: false,
				alwaysAllowWriteOutsideWorkspace: false,
				alwaysAllowWriteProtected: false,
				allowedWriteFiles: ["drafts/**"],
			},
			cwd: "/workspace/project",
			ask: "tool",
			text,
			isProtected: forceApproval,
			fileTargets: autoApprovalContext?.fileTargets,
		})
		expect(decision).toEqual({ decision: "ask" })
	})
})
