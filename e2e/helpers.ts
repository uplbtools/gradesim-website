import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

export const backup = fs.readFileSync(new URL('../src/lib/fixtures/backup.json', import.meta.url));
export const amisGrades = fs.readFileSync(new URL('./fixtures/amis-grades.json', import.meta.url));

export async function open(page: Page, path = '/') {
	await page.goto(path);
	await page.locator('html[data-app-ready]').waitFor({ state: 'attached' });
}

export async function openImport(page: Page) {
	const details = page.locator('details.import-entry');
	if ((await details.count()) > 0 && (await details.getAttribute('open')) === null) {
		const toolbarBtn = page.locator('.toolbar').getByRole('button', { name: 'Import grades' });
		if ((await toolbarBtn.count()) > 0 && (await toolbarBtn.isVisible())) {
			await toolbarBtn.click();
		} else {
			await details.locator('> summary').click();
		}
	}
}

export async function importFixture(page: Page) {
	await open(page);
	await page.getByTestId('file-input').first().setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
}

// WebKit has no clipboard permission to grant, so the link tests read what the page copies.
export async function copied(page: Page, button: string) {
	await page.evaluate(() => {
		navigator.clipboard.writeText = async (text) => void ((window as unknown as { copied: string }).copied = text);
	});
	await page.getByRole('button', { name: button }).click();
	await expect(page.getByText('The link is copied.')).toBeVisible();
	return page.evaluate(() => (window as unknown as { copied: string }).copied);
}

// Most planner tests read the sheet, which a wide screen only shows when picked.
export function useSheetView() {
	test.beforeEach(async ({ page }, info) => {
		if (!info.title.includes('@map')) await page.addInitScript(() => localStorage.setItem('gradesim:planView', 'sheet'));
	});
}
