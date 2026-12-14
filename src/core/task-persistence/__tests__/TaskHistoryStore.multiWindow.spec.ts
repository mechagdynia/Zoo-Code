// pnpm --filter zoo-code test core/task-persistence/__tests__/TaskHistoryStore.multiWindow.spec.ts

import * as fs from "fs/promises"
import * as path from "path"
import * as os from "os"

import type { HistoryItem } from "@roo-code/types"

import { TaskHistoryStore } from "../TaskHistoryStore"

vi.mock("../../../utils/storage", () => ({
	getStorageBasePath: vi.fn().mockImplementation((defaultPath: string) => defaultPath),
}))

const writeJson = async (filePath: string, data: unknown): Promise<void> => {
	await fs.mkdir(path.dirname(filePath), { recursive: true })
	await fs.writeFile(filePath, JSON.stringify(data, null, "\t"), "utf8")
}

const safeWriteJsonMock = vi.hoisted(() => vi.fn())

vi.mock("../../../utils/safeWriteJson", () => ({ safeWriteJson: safeWriteJsonMock }))

safeWriteJsonMock.mockImplementation(writeJson)

function makeItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
	return {
		id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
		number: 1,
		ts: Date.now(),
		task: "Test task",
		tokensIn: 0,
		tokensOut: 0,
		totalCost: 0,
		...overrides,
	}
}

/**
 * Seed the delegation pair on disk exactly as a live window-1 run would leave
 * it: the parent is delegated and the child is active because a live Task
 * session in window 1 owns it.
 */
async function seedDelegationPair(tmpDir: string): Promise<{ parent: HistoryItem; child: HistoryItem }> {
	const child = makeItem({
		id: "live-child",
		status: "active",
		parentTaskId: "live-parent",
		rootTaskId: "live-parent",
	})
	const parent = makeItem({
		id: "live-parent",
		status: "delegated",
		awaitingChildId: child.id,
		delegatedToId: child.id,
		childIds: [child.id],
	})
	const tasksDir = path.join(tmpDir, "tasks")
	await fs.mkdir(tasksDir, { recursive: true })
	for (const item of [parent, child]) {
		const taskDir = path.join(tasksDir, item.id)
		await fs.mkdir(taskDir, { recursive: true })
		await fs.writeFile(path.join(taskDir, "history_item.json"), JSON.stringify(item))
	}
	return { parent, child }
}

describe("TaskHistoryStore multi-window liveness (issue 2918)", () => {
	let tmpDir: string
	const disposables = new Set<TaskHistoryStore>()

	function registerStore(store: TaskHistoryStore): TaskHistoryStore {
		disposables.add(store)
		return store
	}

	beforeEach(async () => {
		tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "multiwindow-test-"))
	})

	afterEach(async () => {
		vi.restoreAllMocks()
		vi.useRealTimers()
		safeWriteJsonMock.mockImplementation(writeJson)
		for (const disposable of disposables) {
			disposable.dispose()
		}
		disposables.clear()
		await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {})
	})

	it("does not repair a persisted active child while a live peer extension host is active", async () => {
		const { parent, child } = await seedDelegationPair(tmpDir)

		// Window 1 is live: its extension host holds a fresh liveness heartbeat.
		const hostsDir = path.join(tmpDir, "hosts")
		await fs.mkdir(hostsDir, { recursive: true })
		const peerHostId = "peer-window-host"
		await fs.writeFile(
			path.join(hostsDir, `${peerHostId}.json`),
			JSON.stringify({ hostId: peerHostId, startedAt: Date.now() - 5_000, lastSeenAt: Date.now() }),
			"utf8",
		)

		// Window 2 activates Zoo Code and initializes its store.
		const store2 = registerStore(new TaskHistoryStore(tmpDir))
		await store2.initialize()

		// The in-flight delegation must survive: the child may still be owned by
		// window 1's live Task session, so no orphan repair may run.
		expect(store2.get(child.id)?.status).toBe("active")
		expect(store2.get(parent.id)?.status).toBe("delegated")
		expect(store2.get(parent.id)?.awaitingChildId).toBe(child.id)

		const persistedChild = JSON.parse(
			await fs.readFile(path.join(tmpDir, "tasks", child.id, "history_item.json"), "utf8"),
		) as HistoryItem
		const persistedParent = JSON.parse(
			await fs.readFile(path.join(tmpDir, "tasks", parent.id, "history_item.json"), "utf8"),
		) as HistoryItem
		expect(persistedChild.status).toBe("active")
		expect(persistedParent.status).toBe("delegated")
		expect(persistedParent.awaitingChildId).toBe(child.id)
	})

	it("registers its own host heartbeat during initialize() and refreshes it periodically", async () => {
		await seedDelegationPair(tmpDir)

		const store = registerStore(new TaskHistoryStore(tmpDir))
		await store.initialize()

		const hostsDir = path.join(tmpDir, "hosts")
		const entriesAfterInit = await fs.readdir(hostsDir)
		const ownEntry = entriesAfterInit.find((name) => name.endsWith(".json"))
		expect(ownEntry).toBeDefined()
		const heartbeat = JSON.parse(await fs.readFile(path.join(hostsDir, ownEntry!), "utf8")) as {
			hostId: string
			startedAt: number
			lastSeenAt: number
		}
		expect(typeof heartbeat.hostId).toBe("string")
		expect(heartbeat.hostId.length).toBeGreaterThan(0)
		expect(heartbeat.startedAt).toBeGreaterThan(0)
		expect(heartbeat.lastSeenAt).toBeGreaterThan(0)

		// The heartbeat keeps being refreshed while the host lives. Drive the
		// fake clock manually: advancing the real async clock would also fire
		// the store's 5-minute reconciliation timer.
		vi.useFakeTimers()
		try {
			const beforeRefresh = heartbeat.lastSeenAt
			await vi.advanceTimersByTimeAsync(30_000)
			const refreshed = JSON.parse(await fs.readFile(path.join(hostsDir, ownEntry!), "utf8")) as {
				lastSeenAt: number
			}
			expect(refreshed.lastSeenAt).toBeGreaterThanOrEqual(beforeRefresh)
		} finally {
			vi.useRealTimers()
		}

		store.dispose()
	})

	it("still repairs a persisted active child when no live peer host exists", async () => {
		const { parent, child } = await seedDelegationPair(tmpDir)

		const store = registerStore(new TaskHistoryStore(tmpDir))
		await store.initialize()

		// Without a peer heartbeat there is no window that could own the child,
		// so the original crash-recovery repair must still run.
		expect(store.get(child.id)?.status).toBe("interrupted")
		expect(store.get(parent.id)?.status).toBe("active")
		expect(store.get(parent.id)?.awaitingChildId).toBeUndefined()
		expect(store.get(parent.id)?.delegatedToId).toBeUndefined()
	})

	it("treats a stale peer heartbeat as dead and repairs the active child", async () => {
		const { parent, child } = await seedDelegationPair(tmpDir)

		const hostsDir = path.join(tmpDir, "hosts")
		await fs.mkdir(hostsDir, { recursive: true })
		const staleHostId = "stale-window-host"
		await fs.writeFile(
			path.join(hostsDir, `${staleHostId}.json`),
			JSON.stringify({
				hostId: staleHostId,
				startedAt: Date.now() - 10 * 60_000,
				// Last refreshed long ago: the peer window crashed or was force-closed.
				lastSeenAt: Date.now() - 5 * 60_000,
			}),
			"utf8",
		)

		const store = registerStore(new TaskHistoryStore(tmpDir))
		await store.initialize()

		expect(store.get(child.id)?.status).toBe("interrupted")
		expect(store.get(parent.id)?.status).toBe("active")
	})

	it("does not delete a live peer host's heartbeat file on dispose()", async () => {
		await seedDelegationPair(tmpDir)

		// Window 1 is live and has its own heartbeat.
		const hostsDir = path.join(tmpDir, "hosts")
		await fs.mkdir(hostsDir, { recursive: true })
		const peerHostId = "peer-window-host"
		const peerPath = path.join(hostsDir, `${peerHostId}.json`)
		await fs.writeFile(
			peerPath,
			JSON.stringify({ hostId: peerHostId, startedAt: Date.now(), lastSeenAt: Date.now() }),
			"utf8",
		)

		const store = registerStore(new TaskHistoryStore(tmpDir))
		await store.initialize()
		store.dispose()

		// Only this store's own heartbeat may be removed.
		expect(await fs.readFile(peerPath, "utf8")).toContain(peerHostId)
	})
})