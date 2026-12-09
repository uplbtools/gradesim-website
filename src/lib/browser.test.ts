import { expect, test } from 'vitest';
import { clearsStorage, inAppBrowser, installPath } from './browser.ts';

const UA = {
	chrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
	edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
	firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0',
	firefoxAndroid: 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0',
	safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
	safariPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
	chromePhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.0.0 Mobile/15E148 Safari/604.1',
	firefoxPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15',
	chromeAndroid: 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
	facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0;FBBV/1]',
	instagram: 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android'
};

test('each browser gets the one way it can load grades', () => {
	expect(installPath(UA.chrome)).toBe('chrome');
	expect(installPath(UA.edge)).toBe('edge');
	expect(installPath(UA.firefox)).toBe('firefox');
	expect(installPath(UA.firefoxAndroid)).toBe('firefox');
	for (const ua of [UA.safariMac, UA.safariPhone, UA.chromePhone, UA.firefoxPhone, UA.chromeAndroid]) expect(installPath(ua)).toBe('bookmark');
	expect(installPath(UA.safariMac, 5)).toBe('bookmark');
});

test('an app that opens links in its own browser is spotted', () => {
	expect(inAppBrowser(UA.facebook)).toBe(true);
	expect(inAppBrowser(UA.instagram)).toBe(true);
	expect(inAppBrowser(UA.safariPhone)).toBe(false);
	expect(inAppBrowser(UA.chrome)).toBe(false);
});

test('only WebKit browsers get the note about cleared grades', () => {
	for (const ua of [UA.safariMac, UA.safariPhone, UA.chromePhone, UA.firefoxPhone]) expect(clearsStorage(ua)).toBe(true);
	for (const ua of [UA.chrome, UA.edge, UA.firefox, UA.chromeAndroid]) expect(clearsStorage(ua)).toBe(false);
});
