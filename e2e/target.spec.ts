import { expect, test } from '@playwright/test';
import { importFixture, open } from './helpers.ts';

test('Target tab computes required average for honors and supports custom targets', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Target', exact: true }).click();
	const panel = page.locator('#panel-whatif');
	await expect(panel).toContainText(/Average you need|Best GWA still possible/);
	await expect(panel).toContainText(/units left/);

	await panel.getByRole('radio', { name: /Summa Cum Laude/i }).check();
	await expect(panel).toContainText(/Summa cum laude/i);

	await panel.getByLabel('Custom target GWA').fill('1.60');
	await expect(panel).toContainText(/1\.60/);
});

test('Target tab prompts for a degree program when grades exist without one', async ({ page }) => {
	await open(page);
	await page.getByLabel('Course 1 grade').selectOption('1.25');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await page.getByRole('tab', { name: 'Target', exact: true }).click();
	const prompt = page.locator('#panel-whatif').getByLabel('Pick your degree program');
	await expect(prompt).toBeVisible();
	await prompt.selectOption('BSCS');
	await expect(page.locator('#panel-whatif')).toContainText(/units left/);
});
