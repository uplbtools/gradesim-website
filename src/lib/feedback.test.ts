import { expect, test } from 'vitest';
import { POST } from '../../api/feedback.ts';
import { feedbackIssue, validateFeedback } from './feedback.ts';

test('validateFeedback cleans valid input and refuses bad payloads', () => {
	expect(
		validateFeedback({
			kind: 'bug',
			message: 'The checklist dialog clips on <script>@ping</script> mobile.',
			contact: 'student@up.edu.ph',
			page: '/curricula/'
		})
	).toEqual({
		kind: 'bug',
		message: 'The checklist dialog clips on scriptping/script mobile.',
		contact: 'studentup.edu.ph',
		page: '/curricula/'
	});

	expect(validateFeedback({ kind: 'nope', message: 'Long enough feedback text.' })).toMatch(/type/);
	expect(validateFeedback({ kind: 'idea', message: 'too short' })).toMatch(/10 characters/);
	expect(validateFeedback({ kind: 'other', message: 'a'.repeat(1501) })).toMatch(/1500/);
});

test('feedbackIssue formats a [Feedback] GitHub issue', () => {
	const issue = feedbackIssue({
		kind: 'idea',
		message: 'Add dark mode toggle shortcut.',
		page: '/',
		contact: 'handle'
	});
	expect(issue.title).toBe('[Feedback] Idea: Add dark mode toggle shortcut.');
	expect(issue.body).toContain('**Page:** /');
	expect(issue.body).toContain('**Contact:** handle');
	expect(issue.body).toContain('Add dark mode toggle shortcut.');
});

test('feedback endpoint enforces token, origin, payload size and validation', async () => {
	const mk = (body: string, origin = 'https://gradesim.uplb.tools') =>
		new Request('https://gradesim.uplb.tools/api/feedback', {
			method: 'POST',
			headers: { origin },
			body
		});

	delete process.env.GRADESIM_FIX_TOKEN;
	expect((await POST(mk('{}'))).status).toBe(503);

	process.env.GRADESIM_FIX_TOKEN = 'test';
	expect((await POST(mk('{}', 'https://example.com'))).status).toBe(403);
	expect((await POST(mk('x'.repeat(4097)))).status).toBe(413);
	expect((await POST(mk('not json'))).status).toBe(400);
	expect((await POST(mk(JSON.stringify({ kind: 'bug', message: 'short' })))).status).toBe(400);
	delete process.env.GRADESIM_FIX_TOKEN;
});
