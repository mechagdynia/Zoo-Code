import { useState, useEffect, useMemo, useCallback } from "react"
import { Fzf } from "fzf"

import { highlightFzfMatch } from "@/utils/highlight"
import { useExtensionState } from "@/context/ExtensionStateContext"

import { getTaskDisplayTitle } from "./types"

type SortOption = "newest" | "oldest" | "mostExpensive" | "mostTokens" | "mostRelevant"

/**
 * Persists the workspace scope filter across view remounts and window reloads
 * (issue #2864). The webview's localStorage survives reloads, so an explicit
 * user choice ("All") is remembered instead of resetting to "Current".
 */
const SHOW_ALL_WORKSPACES_STORAGE_KEY = "zoo-code.showAllWorkspaces"

const readPersistedShowAllWorkspaces = (): boolean | undefined => {
	try {
		const persisted = localStorage.getItem(SHOW_ALL_WORKSPACES_STORAGE_KEY)
		if (persisted === "true") return true
		if (persisted === "false") return false
	} catch {
		// localStorage can be unavailable (private browsing, blocked storage);
		// fall back to the computed default.
	}
	return undefined
}

export const useTaskSearch = () => {
	const { taskHistory, cwd, workspaceFolders } = useExtensionState()
	const [searchQuery, setSearchQuery] = useState("")
	const [sortOption, setSortOption] = useState<SortOption>("newest")
	const [lastNonRelevantSort, setLastNonRelevantSort] = useState<SortOption | null>("newest")
	// A multi-root window scopes history to all roots by default: the active
	// editor's root (cwd) silently follows focus and would otherwise hide the
	// rest of the workspace's history as soon as a file in another root is
	// focused (issue #2864).
	const isMultiRoot = (workspaceFolders?.length ?? 0) > 1
	const [showAllWorkspaces, setShowAllWorkspacesState] = useState<boolean>(
		() => readPersistedShowAllWorkspaces() ?? isMultiRoot,
	)
	const setShowAllWorkspaces = useCallback(
		(value: boolean) => {
			setShowAllWorkspacesState(value)
			try {
				localStorage.setItem(SHOW_ALL_WORKSPACES_STORAGE_KEY, String(value))
			} catch {
				// Persistence is best-effort; the in-memory state still applies.
			}
		},
		[],
	)

	useEffect(() => {
		if (searchQuery && sortOption !== "mostRelevant" && !lastNonRelevantSort) {
			setLastNonRelevantSort(sortOption)
			setSortOption("mostRelevant")
		} else if (!searchQuery && sortOption === "mostRelevant" && lastNonRelevantSort) {
			setSortOption(lastNonRelevantSort)
			setLastNonRelevantSort(null)
		}
	}, [searchQuery, sortOption, lastNonRelevantSort])

	const presentableTasks = useMemo(() => {
		let tasks = taskHistory.filter((item) => item.ts && item.task)
		if (!showAllWorkspaces) {
			tasks = tasks.filter((item) => item.workspace === cwd)
		}
		return tasks
	}, [taskHistory, showAllWorkspaces, cwd])

	const fzf = useMemo(() => {
		return new Fzf(presentableTasks, {
			selector: (item) => `${getTaskDisplayTitle(item)} ${item.task}`,
		})
	}, [presentableTasks])

	const tasks = useMemo(() => {
		let results = presentableTasks

		if (searchQuery) {
			const searchResults = fzf.find(searchQuery)
			results = searchResults.map((result) => {
				const positions = Array.from(result.positions)
				const displayTitle = getTaskDisplayTitle(result.item)
				const taskEndIndex = displayTitle.length

				return {
					...result.item,
					highlight: highlightFzfMatch(
						displayTitle,
						positions.filter((p) => p < taskEndIndex),
					),
					workspace: result.item.workspace,
				}
			})
		}

		// Then sort the results
		return [...results].sort((a, b) => {
			switch (sortOption) {
				case "oldest":
					return (a.ts || 0) - (b.ts || 0)
				case "mostExpensive":
					return (b.totalCost || 0) - (a.totalCost || 0)
				case "mostTokens":
					const aTokens = (a.tokensIn || 0) + (a.tokensOut || 0) + (a.cacheWrites || 0) + (a.cacheReads || 0)
					const bTokens = (b.tokensIn || 0) + (b.tokensOut || 0) + (b.cacheWrites || 0) + (b.cacheReads || 0)
					return bTokens - aTokens
				case "mostRelevant":
					// Keep fuse order if searching, otherwise sort by newest
					return searchQuery ? 0 : (b.ts || 0) - (a.ts || 0)
				case "newest":
				default:
					return (b.ts || 0) - (a.ts || 0)
			}
		})
	}, [presentableTasks, searchQuery, fzf, sortOption])

	return {
		tasks,
		searchQuery,
		setSearchQuery,
		sortOption,
		setSortOption,
		lastNonRelevantSort,
		setLastNonRelevantSort,
		showAllWorkspaces,
		setShowAllWorkspaces,
	}
}
