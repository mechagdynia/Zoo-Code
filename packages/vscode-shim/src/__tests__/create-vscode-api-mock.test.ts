import { describe, it, expect } from "vitest"
import { createVSCodeAPIMock } from "../api/create-vscode-api-mock.js"

describe("createVSCodeAPIMock", () => {
	it("should provide env.isTelemetryEnabled and env.onDidChangeTelemetryEnabled", () => {
		const mock = createVSCodeAPIMock("/fake/extension", "/fake/workspace")

		// Verify telemetry properties exist
		expect(mock.env).toBeDefined()
		expect("isTelemetryEnabled" in mock.env).toBe(true)
		expect("onDidChangeTelemetryEnabled" in mock.env).toBe(true)

		// Verify isTelemetryEnabled is a boolean
		expect(typeof mock.env.isTelemetryEnabled).toBe("boolean")

		// Verify onDidChangeTelemetryEnabled is a function
		expect(typeof mock.env.onDidChangeTelemetryEnabled).toBe("function")
	})

	it("should allow subscribing to onDidChangeTelemetryEnabled", () => {
		const mock = createVSCodeAPIMock("/fake/extension", "/fake/workspace")

		const disposable = mock.env.onDidChangeTelemetryEnabled((_value: boolean) => {
			// Listener registered
		})

		// Verify the subscription returns a disposable
		expect(disposable).toBeDefined()
		expect(typeof disposable.dispose).toBe("function")

		// Clean up
		disposable.dispose()
	})

	it("should not throw when extension activation reads telemetry properties", () => {
		const mock = createVSCodeAPIMock("/fake/extension", "/fake/workspace")

		// Simulate what extension.ts does during activation
		expect(() => {
			const telemetryEnabled = mock.env.isTelemetryEnabled
			const subscription = mock.env.onDidChangeTelemetryEnabled(() => {
				// This is the handler from extension.ts
				const _currentSetting = telemetryEnabled
			})
			subscription.dispose()
		}).not.toThrow()
	})
})
