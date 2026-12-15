/** Student feedback sent from GradeSim. Never includes grades or transcript data. */
export type FeedbackKind = 'bug' | 'idea' | 'other';

export interface FeedbackPayload {
	kind: FeedbackKind;
	message: string;
	contact?: string;
	page?: string;
}

export const FEEDBACK_KINDS: [FeedbackKind, string][] = [
	['bug', 'Bug'],
	['idea', 'Idea'],
	['other', 'Other']
];

const KIND_LABELS: Record<FeedbackKind, string> = {
	bug: 'Bug',
	idea: 'Idea',
	other: 'Other'
};

// Text ends up in a public GitHub issue, so HTML/markdown control chars and mentions are dropped.
const cleanInline = (v: unknown, max: number) =>
	String(v ?? '')
		.replace(/[<>`|@[\]]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max);

const cleanMessage = (v: unknown) =>
	String(v ?? '')
		.replace(/[<>`|@[\]]/g, '')
		.replace(/\r\n?/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

/** Returns a sanitized feedback payload, or a human-readable validation error. */
export function validateFeedback(raw: unknown): FeedbackPayload | string {
	const r = (raw ?? {}) as Record<string, unknown>;
	const kind = r.kind;
	if (kind !== 'bug' && kind !== 'idea' && kind !== 'other') {
		return 'Pick a feedback type.';
	}
	const message = cleanMessage(r.message);
	if (message.length < 10) {
		return 'Write at least 10 characters so we know what to look into.';
	}
	if (message.length > 1500) {
		return 'Keep feedback under 1500 characters.';
	}
	const payload: FeedbackPayload = { kind, message };
	const contact = cleanInline(r.contact, 120);
	if (contact) payload.contact = contact;
	const page = cleanInline(r.page, 120);
	if (page) payload.page = page;
	return payload;
}

/** Builds a GitHub issue payload from validated feedback. */
export function feedbackIssue(payload: FeedbackPayload): { title: string; body: string } {
	const firstLine = payload.message.split('\n')[0].replace(/\s+/g, ' ').trim();
	const summary = firstLine.length > 72 ? `${firstLine.slice(0, 72)}...` : firstLine;
	const title = `[Feedback] ${KIND_LABELS[payload.kind]}: ${summary}`.slice(0, 120);
	const lines = [
		`Sent from gradesim.uplb.tools (${KIND_LABELS[payload.kind]}).`,
		''
	];
	if (payload.page) lines.push(`- **Page:** ${payload.page}`);
	if (payload.contact) lines.push(`- **Contact:** ${payload.contact}`);
	if (payload.page || payload.contact) lines.push('');
	lines.push(payload.message);
	return { title, body: lines.join('\n') };
}
