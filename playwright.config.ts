import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:4173';

export default defineConfig({
	testDir: 'e2e',
	webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', port: 4173, reuseExistingServer: false },
	use: {
		baseURL,
		serviceWorkers: 'block',
		storageState: {
			cookies: [],
			origins: [{ origin: baseURL, localStorage: [{ name: 'gradesim-crib-overlay-seen-v1', value: '1' }] }]
		}
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] }, grepInvert: /@phone/ },
		{ name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
		// WebKit requires system libraries not installed on local Linux dev hosts; run it in CI.
		...(process.env.CI ? [{ name: 'iphone', use: { ...devices['iPhone 14'] }, grep: /@phone|phone bookmark|copied link|plan link/ }] : [])
	]
});
