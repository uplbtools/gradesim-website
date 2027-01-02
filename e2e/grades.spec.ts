import { expect, test } from '@playwright/test';
import { importFixture, open, useSheetView } from './helpers.ts';

useSheetView();

test('both semesters keep their grades when each starts with Course 1', async ({ page }) => {
	await open(page);
	for (const [term, grade] of [['1', '1.00'], ['2', '1.50']]) {
		if (term === '2') await page.getByRole('button', { name: 'Add a semester' }).click();
		await page.getByLabel('Academic year', { exact: true }).selectOption('2025');
		await page.getByLabel('Semester', { exact: true }).selectOption(term);
		await page.getByLabel('Course 1 grade').selectOption(grade);
		await page.getByRole('button', { name: 'Save semester' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Saved 1 course' })).toBeVisible();
		await open(page);
	}
	await expect(page.getByTestId('gwa')).toHaveText('1.2500');
	const grades = await page.evaluate(() => JSON.parse(localStorage.getItem('gradesim:v1')!).gradesData.student_grades);
	expect(grades['1251'].values).toHaveLength(1);
	expect(grades['1252'].values).toHaveLength(1);
});

test('quick sem GWA calculator computes without course codes and saves to grades', async ({ page }) => {
	await open(page);
	await expect(page.getByLabel('Course 1 code (optional)')).toHaveCount(0);
	await page.getByRole('button', { name: 'Add course codes' }).click();
	await expect(page.getByLabel('Course 1 code (optional)')).toBeVisible();
	await page.getByRole('button', { name: 'Hide course codes' }).click();
	await page.getByLabel('Course 1 grade').selectOption('1.50');
	await page.getByLabel('Course 2 grade').selectOption('1.00');
	await expect(page.getByTestId('quick-gwa')).toHaveText('1.2500');
	await page.getByLabel('Course 1 units').fill('13');
	await expect(page.getByRole('button', { name: 'Save semester' })).toBeDisabled();
	await page.getByLabel('Course 1 units').fill('abc');
	await expect(page.getByRole('button', { name: 'Save semester' })).toBeDisabled();
	await page.getByLabel('Course 1 units').fill('');
	await expect(page.getByRole('button', { name: 'Save semester' })).toBeEnabled();
	await expect(page.getByTestId('quick-gwa')).toHaveText('1.2500');
	await page.getByRole('button', { name: 'Hide units (all 3)' }).click();
	await expect(page.getByLabel('Course 1 units')).toHaveCount(0);
	await expect(page.getByTestId('quick-gwa')).toHaveText('1.2500');
	await page.getByRole('button', { name: 'Edit units' }).click();
	await page.getByLabel('Course 1 units').fill('3');
	await expect(page.getByTestId('quick-standing')).toHaveText('University Scholar GWA');
	await expect(page.getByRole('region', { name: 'Simple GWA story card' })).toBeVisible();
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.2500');
	await expect(page.locator('details.group').first()).toContainText('Course 1');
	await expect(page.locator('details.group').first()).toContainText('Course 2');
});

test('with no program picked, the GWA shows and one prompt asks for the program', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Add course codes' }).click();
	await page.getByLabel('Course 1 code (optional)').fill('CMSC 12');
	await page.getByLabel('Course 1 grade').selectOption('1.00');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.0000');
	await expect(page.getByText(/laude range/)).toHaveCount(0);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.locator('#panel-planner').getByLabel('Pick your degree program').selectOption('BSCS');
	await expect(page.locator('#panel-planner').getByLabel('Pick your degree program')).toHaveCount(0);
	await expect(page.getByLabel('Your degree program')).toHaveValue('BSCS');
	await expect(page.getByRole('heading', { name: /^Graduate / })).toBeVisible();
});

test('manual entry picks a program and the header switches programs', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Add course codes' }).click();
	await page.getByLabel('Course 1 code (optional)').fill('CHEM 18');
	await page.getByLabel('Course 1 grade').selectOption('1.75');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await page.getByLabel('Pick your degree program').selectOption('BSCHEM');
	await page.getByRole('tab', { name: 'Planner' }).click();
	const switcher = page.getByRole('combobox', { name: 'Your degree program' });
	await expect(switcher).toHaveValue('BSCHEM');
	await expect(page.getByText('Showing BS Computer Science by default.')).toHaveCount(0);
	await switcher.selectOption('BSBIO');
	await expect(switcher).toHaveValue('BSBIO');
});

test('manual entry: add courses by hand with or without course codes and the GWA shows', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Add course codes' }).click();
	await page.getByLabel('Course 1 code (optional)').fill('CMSC 12');
	await page.getByLabel('Course 1 grade').selectOption('1.50');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.5000');

	await page.getByRole('button', { name: 'Add or edit grades' }).click();
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByLabel(/Course code/)).toBeFocused();
	await expect(page.getByText('Pick a grade or enter a course code.')).toBeVisible();
	await page.getByLabel(/Course code/).fill('CMSC 21');
	await expect(page.getByText('Pick a grade or enter a course code.')).toHaveCount(0);
	await expect(page.getByText('Fundamentals of Programming, 3 units')).toBeVisible();
	await expect(page.getByLabel('Title')).toHaveCount(0);
	await page.getByLabel(/Course code/).fill('');
	await page.getByLabel('Grade', { exact: true }).selectOption('2.50');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');
	await page.getByLabel('Grade for Course 1').selectOption('1.50');
	await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
	await page.getByLabel('Grade for Course 1').selectOption('2.50');
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');

	await page.getByLabel(/Course code/).fill('ZZZ 99');
	await page.locator('#ge-units').fill('');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByText('Units should be a number from 0 to 12.')).toBeVisible();
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');

	await open(page);
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');
});

test('Grades stays uncluttered while Target and Planner hold honors and graduation details', async ({ page }) => {
	await importFixture(page);
	await expect(page.getByTestId('honors-need')).toHaveCount(0);
	await expect(page.getByTestId('grad-line')).toHaveCount(0);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await expect(page.getByTestId('grad-term')).toBeVisible();
});

test('Leave out sits in edit mode and a left-out course stays marked', async ({ page }) => {
	await importFixture(page);
	await expect(page.locator('.excl')).toHaveCount(0);
	await page.getByRole('button', { name: 'Add or edit grades' }).click();
	await page.locator('.excl').first().click();
	await page.getByRole('button', { name: 'Done editing' }).click();
	await expect(page.locator('.excl')).toHaveText(['Left out']);
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');
});

test('progress in one tab syncs live to another open tab', async ({ page, context }) => {
	await importFixture(page);
	const second = await context.newPage();
	await open(second, '/#planner');
	await expect(second.getByRole('combobox', { name: 'Your degree program' })).toHaveValue('BSCS');

	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByRole('combobox', { name: 'Your degree program' }).selectOption('BSCHEM');
	await expect(second.getByRole('combobox', { name: 'Your degree program' })).toHaveValue('BSCHEM');
	await second.close();
});

test('shareable GWA story card is visible by default on home page', async ({ page }) => {
	await importFixture(page);
	const card = page.getByRole('region', { name: 'Simple GWA story card' });
	await expect(card).toBeVisible();
	const preview = card.locator('img.story-preview');
	await expect(preview).toHaveAttribute('src', /^blob:/);
	await expect(card.getByRole('button', { name: 'Save story card' })).toBeEnabled();
	const beforeName = await preview.getAttribute('src');
	await card.getByLabel('Name on the card').fill('Iska');
	await expect(preview).not.toHaveAttribute('src', beforeName!);
	const background = await page.evaluate(() => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 32;
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = 'red';
		ctx.fillRect(0, 0, 32, 32);
		return canvas.toDataURL().split(',')[1];
	});
	const corner = () => preview.evaluate(async (el) => {
		const img = el as HTMLImageElement;
		const src = img.currentSrc;
		try { await img.decode(); } catch { return null; }
		if (src !== img.currentSrc) return null;
		const canvas = document.createElement('canvas');
		canvas.width = img.naturalWidth;
		canvas.height = img.naturalHeight;
		const ctx = canvas.getContext('2d')!;
		ctx.drawImage(img, 0, 0);
		return Array.from(ctx.getImageData(294, 754, 1, 1).data);
	});
	await expect.poll(corner).not.toBeNull();
	const originalCorner = await corner();
	await card.getByLabel('Your photo').setInputFiles({ name: 'background.png', mimeType: 'image/png', buffer: Buffer.from(background, 'base64') });
	await expect.poll(async () => (await corner())?.[1] ?? 999).toBeLessThan(originalCorner![1]);
	await card.getByRole('button', { name: 'Remove photo' }).click();
	await expect.poll(async () => (await corner())?.[1] ?? -1).toBe(originalCorner![1]);

	const scope = card.getByLabel('What to show');
	const firstSem = await scope.locator('option').nth(2).getAttribute('value');
	await scope.selectOption(firstSem!);
	await expect(preview).toHaveAttribute('alt', /Sem/i);
});

test('editing grades lets users change the academic year and semester of a saved term', async ({ page }) => {
	await open(page);
	await page.getByLabel('Academic year', { exact: true }).selectOption('2025');
	await page.getByLabel('Semester', { exact: true }).selectOption('2');
	await page.getByLabel('Course 1 grade').selectOption('1.50');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.locator('details.group summary h2').first()).toHaveText('2nd sem AY 2025-26');

	await page.getByRole('button', { name: 'Add or edit grades' }).click();
	await page.getByLabel('Academic year for 2nd sem AY 2025-26').selectOption('2024');
	await expect(page.locator('details.group summary h2').first()).toHaveText('2nd sem AY 2024-25');

	await page.getByLabel('Semester for 2nd sem AY 2024-25').selectOption('1');
	await expect(page.locator('details.group summary h2').first()).toHaveText('1st sem AY 2024-25');

	const data = await page.evaluate(() => JSON.parse(localStorage.getItem('gradesim:v1')!).gradesData);
	expect(Object.keys(data.student_grades)).toEqual(['1241']);
	expect(data.student_grades['1241'].values).toHaveLength(1);
});
