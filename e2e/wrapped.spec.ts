import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { importFixture } from './helpers.ts';

test('every Wrapped card is drawn on the picnic art, this sem comes first with its GWA, and the overall GWA shows only when asked', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Wrapped' }).click();
	const panel = page.locator('#panel-wrapped');
	const card = panel.getByRole('img', { name: /drawn on a picnic blanket/ });
	await expect(card).toHaveAccessibleName(/^Honor Roll( GWA)?, GWA 1\.8750, 12 units, drawn/);
	await panel.getByLabel('Show units on the card').uncheck();
	await expect(card).not.toHaveAccessibleName(/12 units/);
	await panel.getByLabel('Show units on the card').check();
	await expect(card).toHaveAccessibleName(/12 units/);
	await panel.getByLabel('GWA on the card').selectOption({ label: '1.8x' });
	await expect(card).toHaveAccessibleName(/GWA 1\.8x,/);
	await panel.getByLabel('GWA on the card').selectOption({ label: '1.8750' });
	await expect(card).toHaveAccessibleName(/GWA 1\.8750/);
	await panel.getByRole('combobox', { name: /^Sem/ }).selectOption({ index: 0 });
	await expect(card).not.toHaveAccessibleName(/1\.8750/);
	await panel.getByRole('combobox', { name: /^Sem/ }).selectOption({ index: 2 });
	await panel.getByRole('button', { name: 'Next' }).click();
	await expect(card).toHaveAccessibleName(/^Honor roll, drawn/);
	await panel.getByLabel('GWA on the card').selectOption({ label: '1.9773' });
	await expect(card).toHaveAccessibleName(/^Honor roll, GWA 1\.9773/);
	const blank = await card.getAttribute('src');
	await panel.getByRole('textbox', { name: 'Your name on the card' }).fill('Iska');
	await expect(card).not.toHaveAttribute('src', blank!);
	for (const name of [/Sem stats, Best sem/, /Your highlights/, /Variety pack/, /Early days/]) {
		await panel.getByRole('button', { name: 'Next' }).click();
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

for (const device of ['', ' @phone']) {
	test(`Wrapped adds a local photo to every card and its export${device}`, async ({ page }) => {
		await importFixture(page);
		await page.getByRole('tab', { name: 'Wrapped', exact: true }).click();
		const panel = page.locator('#panel-wrapped');
		const image = panel.locator('.wrapped img.frame');
		await expect(image).toBeVisible();
		const photo = await page.evaluate(() => {
			const canvas = document.createElement('canvas');
			canvas.width = 300;
			canvas.height = 100;
			const ctx = canvas.getContext('2d')!;
			['blue', 'red', 'green'].forEach((color, i) => {
				ctx.fillStyle = color;
				ctx.fillRect(i * 100, 0, 100, 100);
			});
			return canvas.toDataURL().split(',')[1];
		});
		await panel.getByLabel('Your photo', { exact: true }).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
		await expect(panel.getByRole('button', { name: 'Remove photo' })).toBeVisible();
		const pixel = async (x: number, y: number) =>
			image.evaluate(
				async (el, point) => {
					const img = el as HTMLImageElement;
					try {
						await img.decode();
					} catch {
						return [];
					}
					const canvas = document.createElement('canvas');
					canvas.width = img.naturalWidth;
					canvas.height = img.naturalHeight;
					const ctx = canvas.getContext('2d')!;
					ctx.drawImage(img, 0, 0);
					return Array.from(ctx.getImageData(point[0], point[1], 1, 1).data);
				},
				[x, y]
			);
		await expect.poll(() => pixel(294, 754)).toEqual([255, 0, 0, 255]);
		await panel.getByLabel('Your photo', { exact: true }).setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
		await expect(panel.getByRole('alert')).toHaveText("This image couldn't be opened. Try a JPG or PNG.");
		await expect.poll(() => pixel(294, 754)).toEqual([255, 0, 0, 255]);
		const download = page.waitForEvent('download');
		await panel.getByRole('button', { name: 'Save card' }).click();
		const saved = await download;
		expect(saved.suggestedFilename()).toBe('elbi-gradesim-wrapped-1.png');
		const path = await saved.path();
		const exported = fs.readFileSync(path!).toString('base64');
		expect(
			await page.evaluate(async (data) => {
				const img = new Image();
				img.src = `data:image/png;base64,${data}`;
				await img.decode();
				const canvas = document.createElement('canvas');
				canvas.width = img.width;
				canvas.height = img.height;
				const ctx = canvas.getContext('2d')!;
				ctx.drawImage(img, 0, 0);
				return Array.from(ctx.getImageData(294, 754, 1, 1).data);
			}, exported)
		).toEqual([255, 0, 0, 255]);
		for (const [x, y] of [
			[292, 775],
			[728, 498],
			[728, 498],
			[760, 445],
			[845, 425]
		]) {
			await panel.getByRole('button', { name: /^Next/ }).click();
			await expect.poll(() => pixel(x, y)).toEqual([255, 0, 0, 255]);
		}
		await panel.getByLabel('Show my photo spot').uncheck();
		await expect.poll(() => pixel(845, 425)).not.toEqual([255, 0, 0, 255]);
		await panel.getByLabel('Show my photo spot').check();
		await expect.poll(() => pixel(845, 425)).toEqual([255, 0, 0, 255]);
		await panel.getByRole('button', { name: 'Remove photo' }).click();
		await expect(panel.getByRole('button', { name: 'Remove photo' })).toHaveCount(0);
		await expect.poll(() => pixel(845, 425)).not.toEqual([255, 0, 0, 255]);
	});
}
