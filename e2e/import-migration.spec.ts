import { expect, test } from '@playwright/test';
import { amisGrades, backup, copied, importFixture, open, openImport, useSheetView } from './helpers.ts';

useSheetView();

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

test('realistic bare AMIS grades API response imports cleanly with mixed grades and midyear', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (err) => errors.push(err.message));

	await open(page);
	await page.getByTestId('file-input').first().setInputFiles({ name: 'amis-grades.json', mimeType: 'application/json', buffer: amisGrades });
	await expect(page.getByRole('status').first()).toContainText('Imported 12 courses');
	// Credited courses: CMSC 12 (1.25), MATH 27 (5.00), ARTS 1 (1.50), CMSC 21 (1.75), MATH 27 (2.00), CMSC 56 (4.00), KAS 1 (1.50) => 7 x 3 = 21 units, sum = 51 => GWA 2.4286
	await expect(page.getByTestId('gwa')).toHaveText('2.4286');
	await expect(page.locator('details.group')).toHaveCount(4);
	await expect(page.locator('details.group').filter({ has: page.getByRole('heading', { name: 'Midyear AY 2023-24' }) })).toContainText('KAS 1');
	expect(errors).toEqual([]);
});

test('legacy gradesim:v1 storage migrates HK 1..4 and missing fields with zero data loss or duplication', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (err) => errors.push(err.message));

	const legacyBackup = JSON.parse(backup.toString());
	const legacySaved = {
		version: 1,
		gradesData: legacyBackup.gradesData,
		source: 'file',
		fetchedAt: null,
		handEdited: false,
		selectedProgram: 'BSCS',
		excludedCourses: ['3'],
		substitutions: { 'MATH 27': 'MATH 37' },
		removals: {},
		track: null,
		selectedSpecializations: {},
		customCourseStatus: { 'HK 1': 'passed', 'HK 2': 'passed' },
		plannerPins: { 'HK 3': 6080 },
		plannerPetitions: { 'HK 4': true },
		plannerOptions: null,
		checklistFixes: {}
		// Intentionally omit semesterDraft and programPicked to simulate older v1 saves.
	};

	await page.addInitScript((raw) => {
		localStorage.setItem('gradesim:v1', raw);
	}, JSON.stringify(legacySaved));

	await open(page);
	// Course id 3 (ARTS 1, 1.50) is excluded, leaving 11 credited academic courses -> GWA 2.0250
	await expect(page.getByTestId('gwa')).toHaveText('2.0250');

	await page.getByRole('tab', { name: 'Planner', exact: true }).click();
	await page.locator('#panel-planner').getByLabel('Pick your degree program').selectOption('BSCS');
	await expect(page.getByTestId('planner-sheet')).toBeVisible();

	const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('gradesim:v1')!));
	expect(migrated.customCourseStatus).toEqual({ 'HK 11': 'passed', 'HK 12': 'passed' });
	expect(migrated.plannerPins).toEqual({ 'HK 12 (2)': 6080 });
	expect(migrated.plannerPetitions).toEqual({ 'HK 12 (3)': true });
	expect(migrated.excludedCourses).toEqual(['3']);
	expect(migrated.substitutions).toEqual({ 'MATH 27': 'MATH 37' });
	expect(migrated.semesterDraft).toBeTruthy();
	expect(Array.isArray(migrated.semesterDraft.rows)).toBe(true);
	expect(Object.keys(migrated.gradesData.student_grades)).toEqual(['1231', '1232', '1241']);
	const totalCourses = Object.values(migrated.gradesData.student_grades as Record<string, { values: unknown[] }>).reduce((n, t) => n + t.values.length, 0);
	expect(totalCourses).toBe(15);
	expect(errors).toEqual([]);
});

test('a junk file is refused with a reason', async ({ page }) => {
	await open(page);
	await page.getByTestId('file-input').first().setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
	await expect(page.getByRole('status').first()).toContainText("isn't from GradeSim");
});

test('a signed-out AMIS gets its own next step in Import grades', async ({ page }) => {
	await page.addInitScript(() => {
		window.addEventListener('message', (e) => {
			if (e.source !== window || e.data?.type !== 'GRADESIM_PING') return;
			window.postMessage({ type: 'GRADESIM_REPLY', request: 'GRADESIM_PING', payload: { hasGrades: false, lastError: 'not-logged-in' } }, location.origin);
		});
	});
	await open(page);
	await openImport(page);
	await expect(page.getByText("You're signed out of AMIS.")).toBeVisible();
	await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
});

test('imports from the extension through the window bridge and syncs program changes back', async ({ page }) => {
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
	await openImport(page);
	await page.getByRole('button', { name: 'Import from the extension' }).click();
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
	await page.getByRole('button', { name: 'Add course codes' }).click();
	await page.getByLabel('Course 1 code (optional)').fill('CMSC 12');
	await page.getByLabel('Course 1 grade').selectOption('1.50');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await expect(page.getByTestId('gwa')).toHaveText('1.5000');
	await page.evaluate(() => localStorage.setItem('mockExtReady', '1'));
	await page.reload();
	await page.locator('html[data-app-ready]').waitFor({ state: 'attached' });
	await expect(page.getByRole('button', { name: 'Review AMIS import' })).toBeVisible();
	page.once('dialog', (d) => d.accept());
	await page.getByRole('button', { name: 'Review AMIS import' }).click();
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

test('newer grades from the extension prompt for review on the next visit', async ({ page }) => {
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
	await open(page, '/?from=extension');
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await page.reload();
	await page.locator('html[data-app-ready]').waitFor({ state: 'attached' });
	await expect(page.getByTestId('gwa')).toHaveText('1.9773');
	await page.evaluate(() => localStorage.setItem('mockFetchedAt', '2'));
	await page.reload();
	await page.locator('html[data-app-ready]').waitFor({ state: 'attached' });
	await openImport(page);
	page.once('dialog', (d) => d.accept());
	await page.getByRole('button', { name: 'Import from the extension' }).click();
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
	await expect(other.getByText("This shared plan isn't saved in this browser.")).toBeVisible();
	await expect(other.getByTestId('grad-term').locator('span').first()).toHaveText(grad!);
	await expect(other.locator('.pm-card[data-primary][data-code="CMSC 12"]')).toHaveClass(/st-passed/);
	await expect(other.locator('#panel-planner').getByText('1.25')).toHaveCount(0);
	await other.waitForTimeout(200);
	expect(await other.evaluate(() => JSON.stringify(localStorage))).not.toContain('CMSC 12');
	await other.getByRole('button', { name: 'Close it' }).click();
	await expect(other.getByRole('heading', { level: 1 })).toContainText('UP GWA calculator');
	await other.context().close();
});
