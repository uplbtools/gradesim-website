import { expect, test } from 'vitest';
import { saveExtensionPlan } from './bridge.ts';

test('saveExtensionPlan sends GRADESIM_SAVE_PLAN with payload over window.postMessage', async () => {
	const listeners = new Set<(e: MessageEvent) => void>();
	const posted: unknown[] = [];
	const origWindow = globalThis.window;
	const origLocation = globalThis.location;

	const fakeWindow = {
		addEventListener: (_type: string, fn: (e: MessageEvent) => void) => listeners.add(fn),
		removeEventListener: (_type: string, fn: (e: MessageEvent) => void) => listeners.delete(fn),
		postMessage: (msg: unknown, targetOrigin: string) => {
			posted.push({ msg, targetOrigin });
			const data = msg as { type?: string };
			queueMicrotask(() => {
				for (const fn of listeners) {
					fn({
						source: fakeWindow,
						origin: 'https://gradesim.uplb.tools',
						data: { type: 'GRADESIM_REPLY', request: data.type, payload: { ok: true } }
					} as unknown as MessageEvent);
				}
			});
		}
	};

	Object.assign(globalThis, {
		window: fakeWindow,
		location: { origin: 'https://gradesim.uplb.tools' }
	});

	try {
		const patch = {
			selectedProgram: 'BSCS',
			plannerPins: { 'CMSC 128': 2026 * 3 + 1 },
			customCourseStatus: { 'CMSC 21': 'inprogress' as const }
		};
		const ok = await saveExtensionPlan(patch, 500);
		expect(ok).toBe(true);
		expect(posted).toEqual([
			{
				msg: { type: 'GRADESIM_SAVE_PLAN', payload: patch },
				targetOrigin: 'https://gradesim.uplb.tools'
			}
		]);
	} finally {
		Object.assign(globalThis, { window: origWindow, location: origLocation });
	}
});
