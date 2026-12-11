import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

const backup = fs.readFileSync(new URL('../src/lib/fixtures/backup.json', import.meta.url));

async function open(page: Page, path = '/') {
	await page.goto(path);
	await page.locator('html[data-app-ready]').waitFor({ state: 'attached' });
}

// Most planner tests read the sheet, which a wide screen only shows when picked.
test.beforeEach(async ({ page }, info) => {
	if (!info.title.includes('@map')) await page.addInitScript(() => localStorage.setItem('gradesim:planView', 'sheet'));
});

// WebKit has no clipboard permission to grant, so the link tests read what the page copies.
async function copied(page: Page, button: string) {
	await page.evaluate(() => {
		navigator.clipboard.writeText = async (text) => void ((window as unknown as { copied: string }).copied = text);
	});
	await page.getByRole('button', { name: button }).click();
	await expect(page.getByText('The link is copied.')).toBeVisible();
	return page.evaluate(() => (window as unknown as { copied: string }).copied);
}

async function importFixture(page: Page) {
	await open(page);
	await page.getByTestId('file-input').first().setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
}

test('first visit leads with the extension and offers two other ways in', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Your GWA');
	await expect(page.getByText('Your grades stay in this browser.')).toBeVisible();
	await expect(page.locator('#main').getByRole('link', { name: 'Get the extension' })).toHaveAttribute('href', /install\/$/);
	await expect(page.getByRole('button', { name: 'Load a file' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'A plan for the sems you have left' })).toBeVisible();
	await page.getByRole('link', { name: 'Add my grades' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
	await expect(page.getByRole('button', { name: 'Enter grades by hand' })).toBeVisible();
});

test('manual entry picks a program up front and the header switches programs', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Enter grades by hand' }).click();
	await page.getByLabel('Degree program').selectOption('BSCHEM');
	await page.getByLabel('Course code').fill('CHEM 18');
	await page.getByLabel('Grade', { exact: true }).selectOption('1.75');
	await page.getByRole('button', { name: 'Save course' }).click();
	await page.getByRole('tab', { name: 'Planner' }).click();
	const switcher = page.getByRole('combobox', { name: 'Your degree program' });
	await expect(switcher).toHaveValue('BSCHEM');
	await expect(page.getByText('Showing BS Computer Science by default.')).toHaveCount(0);
	await switcher.selectOption('BSBIO');
	await expect(switcher).toHaveValue('BSBIO');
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

test('unknown URLs get the branded 404', async ({ page }) => {
	const res = await page.goto('/does-not-exist/');
	expect(res?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page isn't here");
	await expect(page.getByRole('link', { name: 'Open GradeSim' })).toHaveAttribute('href', '/');
});

test('curricula opens a checklist with a link to plan it', async ({ page }) => {
	await page.goto('/curricula/');
	await page.getByRole('button', { name: 'BS Computer Science' }).click();
	await expect(page.getByAltText('BS Computer Science checklist, page 1')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Plan BS Computer Science in GradeSim' })).toHaveAttribute('href', '/?program=BSCS#planner');
});

test('with no program picked, the GWA shows and one prompt asks for the program', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Enter grades by hand' }).click();
	await page.getByLabel('Course code').fill('CMSC 12');
	await page.getByLabel('Grade', { exact: true }).selectOption('1.00');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.0000');
	await expect(page.getByText(/laude range/)).toHaveCount(0);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByLabel('Pick your degree program').selectOption('BSCS');
	await expect(page.getByLabel('Pick your degree program')).toHaveCount(0);
	await expect(page.getByLabel('Your degree program')).toHaveValue('BSCS');
	await expect(page.getByRole('heading', { name: /^Graduate / })).toBeVisible();
});

test('manual entry: add courses by hand and the GWA shows', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Enter grades by hand' }).click();
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByLabel('Course code')).toBeFocused();
	await page.getByLabel('Course code').fill('CMSC12X!');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByText('Enter a course code like CMSC 12')).toBeVisible();
	await page.getByLabel('Course code').fill('CMSC 12');
	await expect(page.getByText('Enter a course code like CMSC 12')).toHaveCount(0);
	await page.getByLabel('Course code').fill('CMSC 12');
	await expect(page.getByText('Foundations of Computer Science, 3 units')).toBeVisible();
	await expect(page.getByLabel('Title')).toHaveCount(0);
	await page.getByLabel('Grade', { exact: true }).selectOption('1.50');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.5000');

	await page.getByRole('button', { name: 'Add or edit grades' }).click();
	await page.getByLabel('Course code').fill('MATH 27');
	await page.getByLabel('Grade', { exact: true }).selectOption('2.50');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');
	await page.getByLabel('Grade for MATH 27').selectOption('1.50');
	await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
	await page.getByLabel('Grade for MATH 27').selectOption('2.50');
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');

	await page.getByLabel('Course code').fill('ZZZ 99');
	await page.locator('#ge-units').fill('');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByText('Units should be a number from 0 to 12.')).toBeVisible();
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');

	await open(page);
	await expect(page.getByTestId('gwa')).toHaveText('2.0000');
});

test('the Grades tab says what honors need and when you graduate', async ({ page }) => {
	await importFixture(page);
	await expect(page.getByTestId('honors-need')).toContainText(/\d\.\d\d average or better|No Latin honor/);
	await expect(page.getByTestId('grad-line')).toContainText('Graduate');
	await page.getByRole('link', { name: 'See your plan' }).click();
	await expect(page.getByTestId('grad-term')).toBeVisible();
});

test('JSON import from the extension backup', async ({ page }) => {
	await importFixture(page);
	await expect(page.getByRole('status').first()).toContainText('Imported 15 courses');
	// The overall GWA has no Latin honor badge, but the latest sem is Honor Roll.
	await expect(page.locator('.summary .honor')).toHaveCount(0);
	await expect(page.getByTestId('latest-sem-gwa')).toContainText('Honor Roll');
	await expect(page.locator('details.group').filter({ has: page.getByRole('heading', { name: '1st sem AY 2023-24' }) })).toContainText('MATH 27');
	await page.getByRole('tab', { name: 'Target' }).click();
	await expect(page.getByText('Imported 15 courses')).toHaveCount(0);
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

test('a junk file is refused with a reason', async ({ page }) => {
	await open(page);
	await page.getByTestId('file-input').first().setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
	await expect(page.getByRole('status').first()).toContainText("isn't from GradeSim");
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

test('theme toggle cycles and persists', async ({ page }) => {
	await open(page);
	const html = page.locator('html');
	const toggle = page.getByRole('button', { name: /theme/i });
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'light');
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await open(page);
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await page.getByRole('button', { name: /theme/i }).click();
	await expect(html).not.toHaveAttribute('data-theme');
});

test('curricula deep link opens the planner without grades', async ({ page }) => {
	await open(page, '/?program=BSCS#planner');
	await expect(page.getByTestId('planner-sheet')).toBeVisible();
	await page.getByRole('combobox', { name: 'Your degree program' }).selectOption('BSBIO');
	await expect(page.getByText('BS Biology checklist')).toBeVisible();
	await page.reload();
	await expect(page.getByText('BS Biology checklist')).toBeVisible();
	await page.getByRole('button', { name: 'Add your grades' }).click();
	await expect(page.getByRole('link', { name: 'Get the extension' }).first()).toBeVisible();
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

test('content pages and old trailing-slash URLs', async ({ page, request }) => {
	for (const path of ['/about/', '/install/', '/curricula/', '/privacy/', '/terms/']) {
		const res = await page.goto(path);
		expect(res?.status()).toBe(200);
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://gradesim.uplb.tools${path}`);
	}
	const res = await request.get('/privacy', { maxRedirects: 0 });
	expect([301, 308]).toContain(res.status());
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

test('a signed-out AMIS gets its own next step on the welcome screen', async ({ page }) => {
	await page.addInitScript(() => {
		window.addEventListener('message', (e) => {
			if (e.source !== window || e.data?.type !== 'GRADESIM_PING') return;
			window.postMessage({ type: 'GRADESIM_REPLY', request: 'GRADESIM_PING', payload: { hasGrades: false, lastError: 'not-logged-in' } }, location.origin);
		});
	});
	await page.goto('/');
	await expect(page.getByText("You're signed out of AMIS.")).toBeVisible();
	await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
});

test('imports from the extension through the window bridge automatically on load', async ({ page }) => {
	// Stand-in for the Firefox content script: answers the page's requests.
	await page.addInitScript((payload) => {
		window.addEventListener('message', (e) => {
			const type = e.data?.type;
			if (e.source !== window || (type !== 'GRADESIM_PING' && type !== 'GRADESIM_GET_GRADES')) return;
			const reply = type === 'GRADESIM_PING' ? { hasGrades: true } : JSON.parse(payload);
			window.postMessage({ type: 'GRADESIM_REPLY', request: type, payload: reply }, location.origin);
		});
	}, backup.toString());
	await open(page);
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await expect(page.getByRole('status').first()).toContainText('Imported 15 courses as BSCS');
	// A program picked here goes back to the extension.
	await page.evaluate(() => {
		window.addEventListener('message', (e) => {
			if (e.data?.type === 'GRADESIM_SAVE_PLAN') (window as unknown as { saved: unknown }).saved = e.data.payload;
		});
	});
	await page.getByRole('button', { name: 'Change program' }).click();
	await expect(page.getByLabel('Your degree program')).toBeFocused();
	await page.getByLabel('Your degree program').selectOption('BSSTAT');
	await expect.poll(() => page.evaluate(() => (window as unknown as { saved?: { selectedProgram: string } }).saved?.selectedProgram)).toBe('BSSTAT');
});

test('shows an extension sync banner when grades were entered manually first', async ({ page }) => {
	await page.addInitScript((payload) => {
		window.addEventListener('message', (e) => {
			const type = e.data?.type;
			if (e.source !== window || (type !== 'GRADESIM_PING' && type !== 'GRADESIM_GET_GRADES')) return;
			if (localStorage.getItem('mockExtReady') !== '1') return;
			const reply = type === 'GRADESIM_PING' ? { hasGrades: true, fetchedAt: 1 } : JSON.parse(payload);
			window.postMessage({ type: 'GRADESIM_REPLY', request: type, payload: reply }, location.origin);
		});
	}, backup.toString());
	await open(page);
	await page.getByRole('button', { name: 'Enter grades by hand' }).click();
	await page.getByLabel('Course code').fill('CMSC 12');
	await page.getByLabel('Grade', { exact: true }).selectOption('1.50');
	await page.getByRole('button', { name: 'Save course' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.5000');
	await page.evaluate(() => localStorage.setItem('mockExtReady', '1'));
	await page.reload();
	await expect(page.getByRole('button', { name: 'Replace with AMIS grades' })).toBeVisible();
	await page.getByRole('button', { name: 'Replace with AMIS grades' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
});

test('a visit from the extension popup imports the grades and opens the planner', async ({ page }) => {
	await page.addInitScript((payload) => {
		window.addEventListener('message', (e) => {
			const type = e.data?.type;
			if (e.source !== window || (type !== 'GRADESIM_PING' && type !== 'GRADESIM_GET_GRADES')) return;
			const reply = type === 'GRADESIM_PING' ? { hasGrades: true, fetchedAt: 1 } : JSON.parse(payload);
			window.postMessage({ type: 'GRADESIM_REPLY', request: type, payload: reply }, location.origin);
		});
	}, backup.toString());
	await open(page, '/?from=extension&whatif=MATH%2027#planner');
	await expect(page.getByRole('status').first()).toContainText('Imported 15 courses as BSCS');
	await expect(page.getByRole('tab', { name: 'Planner' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByText('MATH 27 is failed on your record')).toBeVisible();
	expect(new URL(page.url()).search).toBe('');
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

test('newer grades from the extension load on the next visit', async ({ page }) => {
	// The stand-in reads AMIS again once localStorage says so, and CMSC 12 comes back as 1.00.
	await page.addInitScript((payload) => {
		window.addEventListener('message', (e) => {
			const type = e.data?.type;
			if (e.source !== window || (type !== 'GRADESIM_PING' && type !== 'GRADESIM_GET_GRADES')) return;
			const fetchedAt = Number(localStorage.getItem('mockFetchedAt') ?? 1);
			const data = { ...JSON.parse(payload), fetchedAt };
			if (fetchedAt > 1) (Object.values(data.gradesData.student_grades)[0] as { values: { grade: string }[] }).values[0].grade = '1.00';
			const reply = type === 'GRADESIM_PING' ? { hasGrades: true, fetchedAt } : data;
			window.postMessage({ type: 'GRADESIM_REPLY', request: type, payload: reply }, location.origin);
		});
	}, backup.toString());
	await open(page);
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await page.reload();
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await page.evaluate(() => localStorage.setItem('mockFetchedAt', '2'));
	await page.reload();
	await expect(page.getByRole('status').first()).toContainText('newer grades from the extension');
	await expect(page.getByTestId('gwa')).not.toHaveText('1.9773');
});

test('the phone bookmark opens GradeSim with the AMIS grades in the link', async ({ page }) => {
	const { BOOKMARKLET } = await import('../src/lib/bookmarklet.ts');
	const amis = JSON.parse(backup.toString()).gradesData;
	await page.route('https://amis.uplb.edu.ph/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>AMIS</p>' }));
	const cors = {
		'access-control-allow-origin': 'https://amis.uplb.edu.ph',
		'access-control-allow-credentials': 'true',
		'access-control-allow-headers': 'authorization,x-session-id'
	};
	await page.route('https://api-amis.uplb.edu.ph/**', (r) =>
		r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ json: amis, headers: cors })
	);
	await page.goto('https://amis.uplb.edu.ph/');
	await page.evaluate(() => localStorage.setItem('auth._token.local', 'Bearer test'));
	page.once('dialog', (d) => d.dismiss());
	await page.route('https://gradesim.uplb.tools/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>GradeSim</p>' }));
	await Promise.all([page.waitForURL(/gradesim\.uplb\.tools\/#d=/), page.evaluate(decodeURIComponent(BOOKMARKLET.slice('javascript:'.length)))]);
	await open(page, '/' + new URL(page.url()).hash);
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await expect(page.getByRole('status').first()).toContainText('from your link');
	expect(page.url()).toMatch(/#grades$/);
});

test('a copied link opens the grades in another browser, and asks before it replaces any', async ({ page, browser }) => {
	await importFixture(page);
	await page.getByText('Open your grades on another device').click();
	await page.getByRole('button', { name: 'Show a QR code' }).click();
	await expect(page.getByRole('img', { name: 'QR code that opens your grades' })).toBeVisible();
	const link = await copied(page, 'Copy a link to my grades');

	const other = await (await browser.newContext()).newPage();
	await other.goto(link);
	await expect(other.getByTestId('gwa')).toHaveText('1.9773');
	await other.context().close();

	let asked = '';
	page.once('dialog', (d) => {
		asked = d.message();
		d.dismiss();
	});
	await page.goto(link);
	await expect.poll(() => asked).toContain('Replace the grades');
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
});

test('a plan link opens the same plan for someone else, with no grades and nothing saved', async ({ page, browser }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	const grad = await page.getByTestId('grad-term').locator('span').first().textContent();
	await page.getByText('Plan settings').click();
	const link = await copied(page, 'Copy a link to this plan');
	// The result notice gives its slot back on the next tap.
	await page.getByTestId('grad-term').click();
	await expect(page.getByText('The link is copied.')).toHaveCount(0);

	const other = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
	await other.goto(link);
	await expect(other.getByText('plan someone shared with you')).toBeVisible();
	await expect(other.getByTestId('grad-term').locator('span').first()).toHaveText(grad!);
	await expect(other.locator('.pm-card[data-primary][data-code="CMSC 12"]')).toHaveClass(/st-passed/);
	await expect(other.getByText('1.25')).toHaveCount(0);
	await other.waitForTimeout(200);
	expect(await other.evaluate(() => JSON.stringify(localStorage))).not.toContain('CMSC 12');
	await other.getByRole('button', { name: 'Close it' }).click();
	await expect(other.getByRole('heading', { level: 1 })).toContainText('Your GWA');
	await other.context().close();
});

test('@phone the welcome screen leads with the AMIS bookmark', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('#main').getByRole('link', { name: 'Get my grades from AMIS' })).toHaveAttribute('href', /install\/#phone$/);
	await expect(page.locator('#main').getByRole('link', { name: 'Get the extension' })).toBeHidden();
	await page.locator('#main').getByRole('link', { name: 'Get my grades from AMIS' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Get your grades from AMIS');
	await expect(page.getByRole('button', { name: 'Copy the bookmark' })).toBeVisible();
	await expect(page.getByText('Add to Firefox')).toBeHidden();
});

test('the extension page leads with the store for this browser', async ({ page, browser }) => {
	await page.goto('/install/');
	await expect(page.getByText('Add to Chrome')).toBeVisible();
	await expect(page.getByText('Add to Firefox')).toBeHidden();
	await page.getByText('Other browsers').click();
	await expect(page.getByText('Add to Firefox')).toBeVisible();
	const safari = await browser.newContext({
		userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
	});
	const mac = await safari.newPage();
	await mac.goto('/install/');
	await expect(mac.getByRole('heading', { level: 1 })).toHaveText('Get your grades from AMIS');
	await expect(mac.getByText('Add to Chrome')).toBeHidden();
	await safari.close();
});

test('every Wrapped card is drawn on the picnic art, this sem comes first with its GWA, and the overall GWA shows only when asked', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Wrapped' }).click();
	const card = page.getByRole('img', { name: /drawn on a picnic blanket/ });
	await expect(card).toHaveAccessibleName(/^Honor Roll, GWA 1\.8750, 12 units, drawn/);
	await page.getByLabel('GWA on the card').selectOption({ label: '1.8x' });
	await expect(card).toHaveAccessibleName(/GWA 1\.8x,/);
	await page.getByLabel('GWA on the card').selectOption({ label: '1.8750' });
	await expect(card).toHaveAccessibleName(/GWA 1\.8750/);
	await page.getByRole('combobox', { name: /^Sem/ }).selectOption({ index: 0 });
	await expect(card).not.toHaveAccessibleName(/1\.8750/);
	await page.getByRole('combobox', { name: /^Sem/ }).selectOption({ index: 2 });
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(card).toHaveAccessibleName(/^Honor roll, drawn/);
	await page.getByLabel('GWA on the card').selectOption({ label: '1.9773' });
	await expect(card).toHaveAccessibleName(/^Honor roll, GWA 1\.9773/);
	const blank = await card.getAttribute('src');
	await page.getByRole('textbox', { name: 'Your name on the card' }).fill('Iska');
	await expect(card).not.toHaveAttribute('src', blank!);
	for (const name of [/Sem stats, Best sem/, /Your highlights/, /Variety pack/, /Early days/]) {
		await page.getByRole('button', { name: 'Next' }).click();
		await expect(card).toHaveAccessibleName(name);
	}
});

test('the sem card can be drawn on the lunch tray', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Wrapped', exact: true }).click();
	const image = page.locator('.wrapped img.frame');
	await expect(image).toBeVisible();
	const before = await image.getAttribute('src');
	await page.getByRole('combobox', { name: /^Card/ }).selectOption('Lunch tray');
	await expect(image).not.toHaveAttribute('src', before!);
	const pixel = await image.evaluate(async (el) => {
		const img = el as HTMLImageElement;
		await img.decode();
		const canvas = document.createElement('canvas');
		canvas.width = img.naturalWidth;
		canvas.height = img.naturalHeight;
		const ctx = canvas.getContext('2d')!;
		ctx.drawImage(img, 0, 0);
		return Array.from(ctx.getImageData(700, 380, 1, 1).data.slice(0, 3));
	});
	expect(Math.min(...pixel)).toBeGreaterThan(220);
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

for (const device of ['', ' @phone']) {
	test(`Wrapped adds a local photo to every card and its export${device}`, async ({ page }) => {
		await importFixture(page);
		await page.getByRole('tab', { name: 'Wrapped', exact: true }).click();
		const image = page.locator('.wrapped img.frame');
		await expect(image).toBeVisible();
		const photo = await page.evaluate(() => {
			const canvas = document.createElement('canvas');
			canvas.width = 300;
			canvas.height = 100;
			const ctx = canvas.getContext('2d')!;
			['blue', 'red', 'green'].forEach((color, i) => { ctx.fillStyle = color; ctx.fillRect(i * 100, 0, 100, 100); });
			return canvas.toDataURL().split(',')[1];
		});
		await page.getByLabel('Your photo', { exact: true }).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
		await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible();
		const pixel = async (x: number, y: number) => image.evaluate(async (el, point) => {
			const img = el as HTMLImageElement;
			try { await img.decode(); } catch { return []; }
			const canvas = document.createElement('canvas');
			canvas.width = img.naturalWidth;
			canvas.height = img.naturalHeight;
			const ctx = canvas.getContext('2d')!;
			ctx.drawImage(img, 0, 0);
			return Array.from(ctx.getImageData(point[0], point[1], 1, 1).data);
		}, [x, y]);
		await expect.poll(() => pixel(294, 754)).toEqual([255, 0, 0, 255]);
		await page.getByLabel('Your photo', { exact: true }).setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
		await expect(page.getByRole('alert')).toHaveText("This image couldn't be opened. Try a JPG or PNG.");
		await expect.poll(() => pixel(294, 754)).toEqual([255, 0, 0, 255]);
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Save this card' }).click();
		const saved = await download;
		expect(saved.suggestedFilename()).toBe('elbi-gradesim-wrapped-1.png');
		const path = await saved.path();
		const exported = fs.readFileSync(path!).toString('base64');
		expect(await page.evaluate(async (data) => {
			const img = new Image();
			img.src = `data:image/png;base64,${data}`;
			await img.decode();
			const canvas = document.createElement('canvas');
			canvas.width = img.width;
			canvas.height = img.height;
			const ctx = canvas.getContext('2d')!;
			ctx.drawImage(img, 0, 0);
			return Array.from(ctx.getImageData(294, 754, 1, 1).data);
		}, exported)).toEqual([255, 0, 0, 255]);
		for (const [x, y] of [[292, 775], [728, 498], [728, 498], [760, 445], [845, 425]]) {
			await page.getByRole('button', { name: 'Next', exact: true }).click();
			await expect.poll(() => pixel(x, y)).toEqual([255, 0, 0, 255]);
		}
		await page.getByLabel('Show my photo spot').uncheck();
		await expect.poll(() => pixel(845, 425)).not.toEqual([255, 0, 0, 255]);
		await page.getByLabel('Show my photo spot').check();
		await expect.poll(() => pixel(845, 425)).toEqual([255, 0, 0, 255]);
		await page.getByRole('button', { name: 'Remove photo' }).click();
		await expect(page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0);
		await expect.poll(() => pixel(845, 425)).not.toEqual([255, 0, 0, 255]);
	});
}

test('page counts carry a path and nothing after it', async ({ page }) => {
	await importFixture(page);
	const sent = await page.evaluate(() => {
		const calls = (window as unknown as { vaq: [string, unknown][] }).vaq.map((c) => [...c]);
		const clean = calls.find((c) => c[0] === 'beforeSend')![1] as (e: { url: string }) => { url: string };
		return {
			url: clean({ url: 'https://gradesim.uplb.tools/?program=BSCS#d=grades' }).url,
			paths: calls.filter((c) => c[0] === 'pageview').map((c) => (c[1] as { path: string }).path)
		};
	});
	expect(sent.url).toBe('https://gradesim.uplb.tools/');
	expect(sent.paths).toContain('/');
	expect(sent.paths).toContain('/tab/grades/');
});

test('shifting draws both grad sems, the passed courses it takes and the rules against your numbers', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Planner' }).click();
	await page.getByText('Thinking of shifting?').click();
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

test('shareable GWA story card opens on home page and in Wrapped Simple style', async ({ page }) => {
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

	await page.getByRole('tab', { name: 'Wrapped' }).click();
	await page.locator('.wrapped .opts select:has(option[value="simple"])').selectOption('simple');
	await expect(page.locator('img.frame')).toHaveAttribute('alt', /simple GWA story card/);
});
