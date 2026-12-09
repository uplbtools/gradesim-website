// Ask the GradeSim extension for the grades it captured from AMIS. Nothing
// leaves the device: the extension answers this page directly.
//
// Chrome, Edge, Opera and Brave: the extension lists this site under
// externally_connectable, so the page can message it by extension id.
// Firefox has no externally_connectable for web pages, so the extension runs a
// small content script on this site that answers window.postMessage requests.
//
// Two requests: GRADESIM_PING says whether grades exist and when the extension
// last read AMIS (sent on load), GRADESIM_GET_GRADES hands them over. It's sent
// when the student clicks Import, and on load once they have imported before
// and the extension has read AMIS since.

/** Store ids. Opera and Brave install from the Chrome Web Store, so they share its id. */
export const EXTENSION_IDS = [
	'mlhklblbhkikcmobmmajckjcbmdinldb', // Chrome Web Store
	'ebiakebpglddgmkdehdjiadnjgkmgnga' // Edge Add-ons
];

type Request = 'GRADESIM_PING' | 'GRADESIM_GET_GRADES';
const REPLY = 'GRADESIM_REPLY';

interface ChromeRuntime {
	sendMessage: (id: string, msg: unknown, cb: (reply: unknown) => void) => void;
	lastError?: unknown;
}

function viaRuntime(id: string, type: Request, timeout: number): Promise<unknown> {
	const rt = (globalThis as unknown as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
	if (!rt?.sendMessage) return Promise.resolve(null);
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(null), timeout);
		try {
			rt.sendMessage(id, { type }, (reply) => {
				clearTimeout(timer);
				void rt.lastError; // read it so Chrome doesn't log "unchecked lastError"
				resolve(reply ?? null);
			});
		} catch {
			clearTimeout(timer);
			resolve(null);
		}
	});
}

function viaWindow(type: Request, timeout: number): Promise<unknown> {
	return new Promise((resolve) => {
		const onMessage = (e: MessageEvent) => {
			if (e.source !== window || e.origin !== location.origin) return;
			if (e.data?.type !== REPLY || e.data.request !== type) return;
			cleanup();
			resolve(e.data.payload ?? null);
		};
		const cleanup = () => {
			clearTimeout(timer);
			window.removeEventListener('message', onMessage);
		};
		const timer = setTimeout(() => {
			cleanup();
			resolve(null);
		}, timeout);
		window.addEventListener('message', onMessage);
		window.postMessage({ type }, location.origin);
	});
}

function firstReply(probes: Promise<unknown>[]): Promise<unknown> {
	return new Promise((resolve) => {
		let pending = probes.length;
		let settled = false;
		if (!pending) {
			resolve(null);
			return;
		}
		for (const p of probes) {
			p.then(
				(val) => {
					if (settled) return;
					if (val != null) {
						settled = true;
						resolve(val);
						return;
					}
					if (--pending === 0) resolve(null);
				},
				() => {
					if (!settled && --pending === 0) resolve(null);
				}
			);
		}
	});
}

async function ask(type: Request, runtimeTimeout: number, windowTimeout = 600): Promise<unknown> {
	if (typeof window === 'undefined') return null;
	return firstReply([
		...EXTENSION_IDS.map((id) => viaRuntime(id, type, runtimeTimeout)),
		viaWindow(type, windowTimeout)
	]);
}

/** Whether the extension has grades and when it last read AMIS, or null when nothing answered. */
export async function probeExtension(timeout = 2500): Promise<{ hasGrades: boolean; fetchedAt: number | null } | null> {
	const r = (await ask('GRADESIM_PING', timeout, Math.min(timeout, 600))) as { hasGrades?: boolean; fetchedAt?: unknown } | null;
	if (!r) return null;
	return { hasGrades: !!r.hasGrades, fetchedAt: typeof r.fetchedAt === 'number' ? r.fetchedAt : null };
}

/** The extension's grades in the same shape as its JSON backup, or null. */
export function getExtensionGrades(timeout = 3000): Promise<unknown> {
	return ask('GRADESIM_GET_GRADES', timeout, timeout);
}
