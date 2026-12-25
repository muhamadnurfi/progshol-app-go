import process from "node:process";
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
	testDir: "./e2e",
	fullyParallel: false,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	workers: 1,
	timeout: 45_000,
	expect: {
		timeout: 10_000,
	},
	reporter: [
		["list"],
		["html", { open: "never", outputFolder: "playwright-report" }],
	],
	outputDir: "test-results",
	use: {
		baseURL,
		locale: "id-ID",
		timezoneId: "Asia/Jakarta",
		trace: "on-first-retry",
		screenshot: "only-on-failure",
		video: "retain-on-failure",
	},
	projects: [
		{
			name: "setup",
			testMatch: /auth\.setup\.ts/,
			teardown: "teardown",
		},
		{
			name: "teardown",
			testMatch: /auth\.teardown\.ts/,
		},
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
			dependencies: ["setup"],
			testIgnore: [/auth\.setup\.ts/, /auth\.teardown\.ts/],
		},
	],
});
