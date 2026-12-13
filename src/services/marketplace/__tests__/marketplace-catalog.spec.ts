// npx vitest services/marketplace/__tests__/marketplace-catalog.spec.ts

import * as fs from "fs/promises"
import * as path from "path"

import * as yaml from "yaml"

import { mcpMarketplaceItemSchema } from "@roo-code/types"

/**
 * Catalog-level tests for the bundled MCP marketplace assets.
 *
 * These tests read the real shipped mcps.yml so that marketplace
 * submissions are validated against the same schema the app uses at
 * runtime, and so that requested additions stay present.
 */

const repoRoot = path.resolve(__dirname, "..", "..", "..", "..")
const mcpsPath = path.join(repoRoot, "src", "assets", "marketplace", "mcps.yml")

describe("bundled MCP marketplace catalog", () => {
	let catalog: ReturnType<typeof mcpMarketplaceItemSchema.parse>[]

	beforeAll(async () => {
		const raw = await fs.readFile(mcpsPath, "utf-8")
		const parsed = yaml.parse(raw) as { items: unknown[] }
		catalog = parsed.items.map((item) => mcpMarketplaceItemSchema.parse(item))
	})

	it("has unique item ids", () => {
		const ids = catalog.map((item) => item.id)
		const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index)
		expect(duplicates).toEqual([])
	})

	it("includes Shop Nobi (issue 2951)", () => {
		const shopNobi = catalog.find((item) => item.id === "shop-nobi")
		expect(shopNobi).toBeDefined()
		expect(shopNobi?.name).toBe("Shop Nobi")
		expect(shopNobi?.url).toBe("https://github.com/Locusive/shop-nobi-claude-plugin")
	})
})
