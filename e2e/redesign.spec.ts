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

test('Import grades sits above the manual calculator, Add a semester sits in the toolbar, and saving does not jump to top', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page.locator('html[data-app-ready]').waitFor();

	const importSummary = page.locator('details.import-entry > summary');
	const calcSummary = page.locator('details.semester-entry > summary');
	const importBox = await importSummary.boundingBox();
	const calcBox = await calcSummary.boundingBox();
	expect(importBox).not.toBeNull();
	expect(calcBox).not.toBeNull();
	expect(importBox!.y).toBeLessThan(calcBox!.y);

	// Enter a course grade, save it, then scroll down to the Add a semester form and save a second term.
	await page.getByLabel('Course 1 grade').selectOption('1.25');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.2500');

	// Reload so the saved-data dashboard starts with Add a semester collapsed in the toolbar.
	await page.reload();
	await page.locator('html[data-app-ready]').waitFor();
	const addBtn = page.getByRole('button', { name: 'Add a semester' });
	const importBtn = page.getByRole('button', { name: 'Import grades' });
	const firstGroup = page.locator('details.group').first();
	const addBox = await addBtn.boundingBox();
	const importBtnBox = await importBtn.boundingBox();
	const groupBox = await firstGroup.boundingBox();
	expect(addBox!.y).toBeLessThan(groupBox!.y);
	expect(importBtnBox!.y).toBeLessThan(groupBox!.y);

	await addBtn.click();
	await expect(page.getByLabel('Course 1 grade')).toBeFocused();
	const saveBtn = page.getByRole('button', { name: 'Save semester' });
	await saveBtn.scrollIntoViewIfNeeded();
	await page.getByLabel('Course 1 grade').selectOption('1.50');
	const scrollBefore = await page.evaluate(() => window.scrollY);
	expect(scrollBefore).toBeGreaterThan(200);
	await saveBtn.click();
	await expect(page.getByRole('status').filter({ hasText: /Saved 1 course to/ })).toBeVisible();
	await page.waitForTimeout(300);
	const scrollAfter = await page.evaluate(() => window.scrollY);
	expect(scrollAfter).toBeGreaterThan(100);
});

test('tab switching keeps container geometry stable and hiding GWA card collapses desktop summary grid', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 867 });
	await page.goto('/');
	await page.locator('html[data-app-ready]').waitFor();

	const wrapBox = () => page.locator('.dash > .wrap').boundingBox();
	const baseline = await wrapBox();
	expect(baseline).not.toBeNull();
	for (const label of ['Target', 'Planner', 'Wrapped', 'Grades']) {
		await page.getByRole('tab', { name: label, exact: true }).click();
		const box = await wrapBox();
		expect(box!.x).toBe(baseline!.x);
		expect(box!.width).toBe(baseline!.width);
	}

	await page.getByLabel('Course 1 grade').selectOption('1.50');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.locator('.home-card')).toHaveCount(1);
	const twoCol = await page.locator('.home-summary').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
	expect(twoCol).toBe(2);
	await page.getByRole('button', { name: 'Hide GWA card' }).click();
	await expect(page.locator('.home-card')).toHaveCount(0);
	const oneCol = await page.locator('.home-summary').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
	expect(oneCol).toBe(1);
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
	await expect(page.getByTestId('quick-gwa')).toHaveText('?.????');
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByTestId('quick-gwa')).toHaveText('1.5000');
});
