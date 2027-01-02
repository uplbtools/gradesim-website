import { expect, test } from '@playwright/test';
import { backup, importFixture, open, useSheetView } from './helpers.ts';

useSheetView();

test('switching programs BSCS -> BAPHILO -> BASOCIO with populated grades produces zero page errors', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (err) => errors.push(err.message));

	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner', exact: true }).click();
	const switcher = page.getByRole('combobox', { name: 'Your degree program' });
	const sheet = page.getByTestId('planner-sheet');

	await expect(switcher).toHaveValue('BSCS');
	await expect(sheet).toBeVisible();
	await expect(page.getByTestId('grad-term')).toContainText('Graduate');

	await switcher.selectOption('BAPHILO');
	await expect(switcher).toHaveValue('BAPHILO');
	await expect(sheet).toBeVisible();
	await expect(page.getByTestId('grad-term')).toContainText('Graduate');

	await switcher.selectOption('BASOCIO');
	await expect(switcher).toHaveValue('BASOCIO');
	await expect(sheet).toBeVisible();
	await expect(sheet.locator('.pl-row[data-primary][data-code="SOC 130"]')).toBeVisible();
	await expect(page.getByTestId('grad-term')).toContainText('Graduate');

	expect(errors).toEqual([]);
});

test('planner surfaces alt courses like SOC 135, GE electives like HUM 3, and AMIS catalog autofill', async ({ page }) => {
	await open(page, '/?program=BASOCIO#planner');
	const sheet = page.getByTestId('planner-sheet');
	await sheet.locator('.pl-row[data-primary][data-code="SOC 130"]').click();
	await expect(page.getByRole('complementary', { name: 'Details for SOC 130' })).toContainText('SOC 135');
	await expect(page.getByRole('complementary', { name: 'Details for SOC 130' })).toContainText('Attitudes and Persuasion');

	const geRow = sheet.locator('.pl-row[data-primary][data-code^="GE "]').first();
	const geCode = await geRow.getAttribute('data-code');
	await geRow.click();
	await expect(page.getByRole('complementary', { name: `Details for ${geCode}` })).toContainText('HUM 3');
	await expect(page.getByRole('complementary', { name: `Details for ${geCode}` })).toContainText('Reading Film, TV, and the Internet');

	await page.getByRole('button', { name: 'Add a course the checklist is missing' }).click();
	await page.getByLabel('Course code', { exact: true }).fill('SOC 135');
	await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Attitudes and Persuasion');
});

test('opening Planner without entering grades lets users switch programs from the navbar', async ({ page }) => {
	await open(page);
	await page.getByRole('tab', { name: 'Planner', exact: true }).click();
	await page.getByLabel('Pick your degree program').selectOption('BSCS');

	const switcher = page.getByRole('combobox', { name: 'Your degree program' });
	await expect(switcher).toBeVisible();
	await expect(switcher).toHaveValue('BSCS');

	await switcher.selectOption('BSBIO');
	await expect(switcher).toHaveValue('BSBIO');
	await expect(page.getByTestId('planner-sheet')).toBeVisible();

	await page.reload();
	await page.locator('html[data-app-ready]').waitFor();
	await expect(switcher).toBeVisible();
	await expect(switcher).toHaveValue('BSBIO');
});

test('planner renders and a failed course shows a retake', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await expect(page.getByTestId('grad-term')).toContainText('Graduate');
	const sheet = page.getByTestId('planner-sheet');
	await expect(sheet.locator('.pl-row.st-retake[data-code="MATH 27"]')).toBeVisible();
	await sheet.getByText(/sems done, \d+ units passed/).click();
	await expect(sheet.locator('.pl-row.st-failed[data-code="MATH 27"]')).toBeVisible();
	await sheet.locator('.pl-row.st-retake[data-code="MATH 27"]').click();
	await expect(page.getByRole('complementary', { name: 'Details for MATH 27' })).toContainText('Analytic Geometry');
	await expect(page).toHaveURL(/#planner$/);
	await sheet.getByText(/You can also take \d+ other course/).click();
	const also = sheet.locator('[data-also]').first();
	const code = await also.getAttribute('data-also');
	await also.click();
	await expect(page.getByRole('complementary', { name: `Details for ${code}` })).toBeVisible();
	await page.getByText('Plan settings').click();
	await expect(page.locator('.pl-menu-pop')).toContainText('Max load per sem');
	await page.getByLabel('Min load per sem').selectOption('18');
	await expect(sheet.getByText('Under your 18-unit minimum.').first()).toBeVisible();
});

test('an old course is credited to a checklist row from the planner', async ({ page }) => {
	const data = JSON.parse(backup.toString());
	data.gradesData.student_grades['1231'].values.push({ id: 99, grade: '2.00', unit_taken: '3', course: { course_code: 'MATH 37', title: 'Mathematical Analysis II' } });
	await open(page);
	await page.getByTestId('file-input').first().setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
	await page.getByRole('tab', { name: 'Planner' }).click();
	const sheet = page.getByTestId('planner-sheet');
	const retake = sheet.locator('.pl-row.st-retake[data-code="MATH 27"]');
	await retake.click();
	await page.getByText('Credit or fix this course').click();
	const credit = page.getByLabel('Credit a course you passed');
	await expect(credit.locator('option')).toHaveText(['None', 'MATH 37, 3 units, 2.00']);
	await credit.selectOption('MATH 37');
	await expect(retake).toHaveCount(0);
	await expect(page.getByRole('complementary', { name: 'Details for MATH 27' })).toContainText('It counts as MATH 27');
	await credit.selectOption('');
	await expect(retake).toBeVisible();
});

test('a checklist fix changes the plan and is listed for sending', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	const sheet = page.getByTestId('planner-sheet');
	await sheet.locator('.pl-row[data-code="CMSC 123"]').click();
	await page.getByRole('button', { name: 'Fix this course' }).click();
	await page.getByRole('spinbutton', { name: 'Units' }).fill('5');
	await page.getByRole('button', { name: 'Save fix' }).click();
	await expect(page.getByRole('region', { name: 'Your fixes to this checklist' })).toContainText('CMSC 123 has 5 units');
	await expect(sheet.locator('.pl-row[data-code="CMSC 123"] .pl-row-units')).toHaveText('5');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(sheet.locator('.pl-row[data-code="CMSC 123"] .pl-row-units')).toHaveText('3');
});

test('the planner says what is left', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await expect(page.getByText(/^\d+ sems(, \d+ midyears?)? and \d+ of \d+ units left\.$/)).toBeVisible();
});

test('curricula deep link opens the planner without grades', async ({ page }) => {
	await open(page, '/?program=BSCS#planner');
	await expect(page.getByTestId('planner-sheet')).toBeVisible();
	await page.getByRole('combobox', { name: 'Your degree program' }).selectOption('BSBIO');
	await expect(page.getByTestId('planner-sheet').getByText('BIO 30').first()).toBeVisible();
	await page.reload();
	await expect(page.getByTestId('planner-sheet').getByText('BIO 30').first()).toBeVisible();
	await page.getByRole('tab', { name: 'Grades', exact: true }).click();
	await expect(page.getByTestId('quick-gwa')).toBeVisible();
	await page.reload();
	await expect(page.getByTestId('planner-sheet')).toHaveCount(0);
});

test('curricula deep link picks the program in the planner', async ({ page }) => {
	await importFixture(page);
	await open(page, '/?program=BSBIO#planner');
	await expect(page.getByRole('combobox', { name: 'Your degree program' })).toHaveValue('BSBIO');
	await expect(page).toHaveURL(/\/#planner$/);
});

test('the planner inside AMIS has its own program picker', async ({ page }) => {
	await page.goto('/amis-planner/');
	await expect(page.getByTestId('planner-sheet')).toBeVisible();
	await page.getByRole('combobox', { name: 'Degree program' }).selectOption('BSBIO');
	await expect(page.getByTestId('planner-sheet').getByText('BIO 30').first()).toBeVisible();
});

test('an open major slot takes the course check in the planner', async ({ page }) => {
	let sent = '';
	await page.route('https://docs.google.com/**', (route) => {
		sent = route.request().postData() ?? '';
		return route.fulfill({ status: 200, body: '' });
	});
	await open(page, '/?program=BSSTAT#planner');
	await page.getByTestId('planner-sheet').locator('.pl-row[data-primary][data-code="MAJ 1"]').click();
	await page.getByRole('button', { name: 'Tell us what you took' }).click();
	await page.getByLabel('Course codes').fill('STAT 164');
	await page.getByLabel('Year level').selectOption('3rd year');
	await page.getByLabel('How do you know they count?').selectOption("It's my best guess");
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	await expect(page.getByText('You told us what you took. Thank you!')).toBeVisible();
	expect(sent).toContain('entry.1230122317=BS+Statistics+%28BSSTAT%29');
	expect(sent).toContain('entry.323619521=3rd+year&entry.1973018930=STAT+164');
});

test('the course check lists courses from the grades', async ({ page }) => {
	let sent = '';
	await page.route('https://docs.google.com/**', (route) => {
		sent = route.request().postData() ?? '';
		return route.fulfill({ status: 200, body: '' });
	});
	await importFixture(page);
	await open(page, '/?program=BSSTAT#planner');
	await page.getByTestId('planner-sheet').locator('details').evaluateAll((els) => els.forEach((e) => ((e as HTMLDetailsElement).open = true)));
	await page.getByTestId('planner-sheet').locator('.pl-row[data-primary][data-code="MAJ 3"]').click();
	await page.getByRole('button', { name: 'Tell us what you took' }).click();
	await expect(page.getByLabel('CMSC 56', { exact: true })).toBeVisible();
	await page.getByLabel('CMSC 57', { exact: true }).check();
	await page.getByLabel('Year level').selectOption('2nd year');
	await page.getByLabel('How do you know they count?').selectOption('My checklist lists them');
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	await expect(page.getByText('You told us what you took. Thank you!')).toBeVisible();
	expect(sent).toContain('entry.323619521=2nd+year&entry.1973018930=CMSC+57&');
});

test('course contributions use the year level the student picks', async ({ page }) => {
	let submitted = '';
	await page.route('https://docs.google.com/forms/**', (route) => {
		submitted = route.request().postData() ?? '';
		return route.fulfill({ status: 200, body: '' });
	});
	await importFixture(page);
	await page.getByRole('combobox', { name: 'Your degree program' }).selectOption('BSSTAT');
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByRole('button', { name: /^MAJ \d+,/ }).first().click();
	await page.getByRole('button', { name: 'Tell us what you took' }).click();
	const year = page.getByRole('combobox', { name: 'Year level' });
	await expect(year).toHaveValue('');
	await expect(year).toHaveAttribute('required', '');
	await year.selectOption('4th year');
	await page.getByRole('textbox', { name: /Other courses|Course codes/ }).fill('STAT 164');
	await page.getByRole('combobox', { name: 'How do you know they count?' }).selectOption('My checklist lists them');
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	await expect(page.getByText('You told us what you took. Thank you!')).toBeVisible();
	const fields = new URLSearchParams(submitted);
	expect(fields.get('entry.323619521')).toBe('4th year');
	expect(fields.get('entry.1973018930')).toBe('STAT 164');
});

test('a checklist link with a what-if fails the course in that program', async ({ page }) => {
	await open(page, '/?program=BSCHEM&whatif=CHEM%2019#planner');
	await expect(page.getByText('Failing CHEM 19')).toBeVisible();
	expect(new URL(page.url()).search).toBe('');
});

test('a deep link with a made-up course or term changes nothing', async ({ page }) => {
	await importFixture(page);
	await open(page, '/?whatif=NOPE%20999#planner');
	await expect(page.getByRole('tab', { name: 'Planner' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByText('NOPE 999')).toHaveCount(0);
	await open(page, '/?take=CMSC%2021&term=99999999999999999');
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await expect(page.getByText(/Room TBA put/)).toHaveCount(0);
});

test('courses from Room TBA land in the plan, and the next sem links back', async ({ page }) => {
	await importFixture(page);
	await open(page, '/?take=CMSC 21,NOPE 1&term=1271#planner');
	await expect(page.getByText('Room TBA put CMSC 21 in 1st sem 2027.')).toBeVisible();
	await expect(page).toHaveURL(/\/#planner$/);
	const link = page.getByRole('link', { name: 'Plan sections in Room TBA' }).first();
	await expect(link).toHaveAttribute('href', /^https:\/\/room-tba\.uplb\.tools\/planner\?plan=/);
});

test('a sem off leaves that sem empty and can be undone', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByText('Plan settings').click();
	const pick = page.getByLabel('Take a sem off');
	const first = await pick.locator('option').nth(1).textContent();
	await pick.selectOption({ index: 1 });
	const sheet = page.getByTestId('planner-sheet');
	await expect(sheet.getByText("You're taking this sem off.")).toBeVisible();
	await sheet.getByRole('button', { name: 'Take it after all' }).click();
	await expect(sheet.getByText("You're taking this sem off.")).toHaveCount(0);
	expect(first).toMatch(/sem \d{4}/);
});

test('@map a wide screen shows the plan as a map with arrows, and remembers the sheet', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	const map = page.getByTestId('planner-map');
	await expect(map.locator('.pm-card[data-primary][data-code="CMSC 123"]')).toBeVisible();
	await expect(page.locator('.pm-edge').first()).toBeAttached();
	await map.locator('.pm-card[data-primary][data-code="CMSC 123"]').click();
	await expect(page.getByRole('complementary', { name: 'Details for CMSC 123' })).toBeVisible();
	await expect(page.locator('.pm-edge.chain').first()).toBeAttached();
	await page.getByRole('button', { name: 'Compact' }).click();
	await expect(map.locator('.pm-card[data-primary][data-code="CMSC 123"] .pm-title')).toBeHidden();
	await expect(page.locator('.pm-edge.chain').first()).toBeAttached();
	await map.locator('.pm-card[data-primary][data-code="CMSC 123"]').click();
	await expect.poll(() => page.locator('.pm-scroll').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
	expect(await map.locator('.pm-card[data-primary][data-code="CMSC 123"] .pm-code').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
	await page.getByRole('button', { name: 'Sheet' }).click();
	await expect(page.getByTestId('planner-sheet')).toBeVisible();
	await page.reload();
	await page.getByRole('tab', { name: 'Planner' }).click();
	await expect(page.getByTestId('planner-sheet')).toBeVisible();
});

test('shifting draws both grad sems, the passed courses it takes and the rules against your numbers', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByText('Compare programs').click();
	await page.getByLabel('Shift to').selectOption('BSBIO');
	await expect(page.getByRole('img', { name: /If you shift to BS Biology, you graduate/ })).toBeVisible();
	await expect(page.getByText('13 of 13 passed courses count (38 units)')).toBeVisible();
	await expect(page.getByText('You have 30 units')).toBeVisible();
	await expect(page.getByText('You have 1.9773')).toBeVisible();
});

test('a course moves to the sem the student picks', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByTestId('planner-sheet').locator('.pl-row[data-code="CMSC 141"]').click();
	const move = page.getByLabel('Move to');
	const later = await move.locator('option:checked + option').getAttribute('value');
	await move.selectOption(later!);
	await expect(page.getByLabel('Move to')).toHaveValue(later!);
});

test('an extra HK 12 moves to midyear when midyear is on', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByText('Plan settings', { exact: true }).click();
	await page.getByRole('checkbox', { name: /Take classes in midyear/ }).check();
	await page.getByTestId('planner-sheet').locator('.pl-row[data-code="HK 12 (2)"]').click();
	const move = page.getByLabel('Move to');
	const midyear = await move.locator('option', { hasText: 'Midyear' }).first().getAttribute('value');
	await move.selectOption(midyear!);
	await expect(page.getByLabel('Move to')).toHaveValue(midyear!);
});

test('a BS ChE major swaps in its own courses', async ({ page }) => {
	await open(page, '/?program=BSCHE#planner');
	const sheet = page.getByTestId('planner-sheet');
	await expect(sheet.locator('.pl-row[data-code="CHE 191"]')).toHaveCount(1);
	await page.locator('#header-major').selectOption('pulp');
	await expect(sheet.locator('.pl-row[data-code="FPPS 111"]')).toHaveCount(1);
	await expect(sheet.locator('.pl-row[data-code="CHE 191"]')).toHaveCount(0);
});

test('compare majors compares BS Human Ecology majors and applies one', async ({ page }) => {
	await open(page, '/?program=BSHE#planner');
	await page.getByText('Compare majors', { exact: true }).click();
	const list = page.locator('.mj-list');
	await expect(list.getByText('Human Settlements Planning')).toBeVisible();
	await expect(list.getByText('Human and Family Development')).toBeVisible();
	await expect(list.getByText('Social Technology')).toBeVisible();
	await page.getByRole('button', { name: 'Use Human and Family Development' }).click();
	await expect(page.locator('#header-major')).toHaveValue('hfd');
});

test('@phone mobile layout stacks the planner terms', async ({ page }) => {
	await importFixture(page);
	const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
	expect(await noSideScroll()).toBe(true);
	await page.getByRole('tab', { name: 'Planner' }).click();
	const sheet = page.getByTestId('planner-sheet');
	await expect(sheet).toHaveCSS('flex-direction', 'column');
	expect(await noSideScroll()).toBe(true);
	await sheet.locator('.pl-row.st-retake[data-code="MATH 27"]').click();
	// On phones the details open inline, inside the term list.
	await expect(sheet.getByRole('complementary', { name: 'Details for MATH 27' })).toBeVisible();
});
