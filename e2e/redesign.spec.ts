import { expect, test } from '@playwright/test';

test('a semester draft survives navigation and reload, then saves once to the selected term', async ({ page }) => {
	await page.goto('/');
	await page.locator('html[data-app-ready]').waitFor();
	await expect(page.getByRole('tab')).toHaveText(['Grades', 'Target', 'Planner', 'Wrapped']);
	await page.getByLabel('Course 1 grade').selectOption('1.00');
	await page.getByLabel('Academic year', { exact: true }).selectOption('2025');
	await page.getByLabel('Semester', { exact: true }).selectOption('2');
	await page.getByRole('tab', { name: 'Planner', exact: true }).click();
	await expect(page.getByText('Pick your degree program')).toBeVisible();
	await page.getByRole('tab', { name: 'Grades', exact: true }).click();
	await expect(page.getByLabel('Course 1 grade')).toHaveValue('1.00');
	await page.reload();
	await page.locator('html[data-app-ready]').waitFor();
	await expect(page.getByLabel('Course 1 grade')).toHaveValue('1.00');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Saved 1 course to 2nd sem AY 2025-26.' })).toBeFocused();
	await expect(page.getByRole('button', { name: 'Save semester' })).toBeDisabled();
	await expect(page.getByTestId('gwa')).toHaveText('1.0000');
	await expect(page.getByText('3/130', { exact: true })).toHaveCount(0);
	await expect(page.locator('.home-card')).toHaveCount(1);
	const data = await page.evaluate(() => JSON.parse(localStorage.getItem('gradesim:v1')!).gradesData);
	expect(data.student_grades['1252'].values).toHaveLength(1);
});

test('empty feature states stay reachable and removing a draft row can be undone', async ({ page }) => {
	await page.goto('/');
	await page.locator('html[data-app-ready]').waitFor();
	await page.getByRole('tab', { name: 'Target', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Set a GWA target' })).toBeVisible();
	await page.getByRole('tab', { name: 'Wrapped', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Make a Wrapped card' })).toBeVisible();
	await page.getByRole('tab', { name: 'Grades', exact: true }).click();
	await page.getByLabel('Course 1 grade').selectOption('1.50');
	await page.getByRole('button', { name: 'Remove Course 1' }).click();
	await expect(page.getByTestId('quick-gwa')).toHaveText('Add grades');
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByTestId('quick-gwa')).toHaveText('1.5000');
});
