import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:5187';
export default defineConfig({
	testDir: './tests/e2e',
	forbidOnly: true,
	retries: 0,
	workers: 1,
	timeout: 35000,
	globalTimeout: 180000,
	expect: { timeout: 10000 },
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		actionTimeout: 10000,
		baseURL,
		trace: 'retain-on-failure',
		serviceWorkers: 'block',
		viewport: { width: 1440, height: 960 },
		channel: process.env.PLAYWRIGHT_CHROME_CHANNEL || undefined
	},
	projects: [
		{ name: 'public', testMatch: /public\.spec\.ts/ },
		{ name: 'member', testIgnore: /public\.spec\.ts/ }
	],
	webServer: {
		command: 'pnpm exec tsx tests/e2e/server.ts',
		url: baseURL + '/privacy',
		reuseExistingServer: false,
		timeout: 120000
	}
});
