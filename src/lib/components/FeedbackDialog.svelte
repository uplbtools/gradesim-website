<script lang="ts">
	import { page } from '$app/state';
	import { FEEDBACK_KINDS, validateFeedback, type FeedbackKind } from '#lib/feedback.ts';
	import Icon from './Icon.svelte';

	let dialog: HTMLDialogElement | undefined = $state();
	let kind = $state<FeedbackKind>('bug');
	let message = $state('');
	let contact = $state('');
	let sending = $state(false);
	let error = $state('');
	let sentUrl = $state('');

	export function open() {
		error = '';
		sentUrl = '';
		dialog?.showModal();
	}

	function close() {
		dialog?.close();
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (sending) return;
		error = '';
		const payload = {
			kind,
			message,
			contact: contact.trim() || undefined,
			page: page.url.pathname
		};
		const checked = validateFeedback(payload);
		if (typeof checked === 'string') {
			error = checked;
			return;
		}
		sending = true;
		try {
			const res = await fetch('/api/feedback', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(checked)
			});
			if (!res.ok) {
				error = "Couldn't send right now. You can open a GitHub issue instead.";
				return;
			}
			const data = (await res.json().catch(() => ({}))) as { url?: string };
			sentUrl = data.url ?? 'sent';
			message = '';
			contact = '';
		} catch {
			error = "Couldn't reach GradeSim right now. You can open a GitHub issue instead.";
		} finally {
			sending = false;
		}
	}
</script>

<dialog bind:this={dialog} aria-labelledby="feedback-title">
	<div class="dlg-head">
		<div>
			<h2 id="feedback-title">Send feedback</h2>
			<p class="muted">Report a bug or suggest an improvement. No grades are sent.</p>
		</div>
		<button class="btn btn-secondary close" type="button" onclick={close} aria-label="Close feedback form">
			<Icon name="x" />
		</button>
	</div>

	{#if sentUrl}
		<div class="receipt" role="status">
			<p><strong>Thanks, your feedback was sent.</strong></p>
			{#if sentUrl.startsWith('http')}
				<p><a href={sentUrl} target="_blank" rel="external noopener">View on GitHub <Icon name="external" size={14} /></a></p>
			{/if}
			<div class="actions">
				<button class="btn btn-primary" type="button" onclick={close}>Done</button>
			</div>
		</div>
	{:else}
		<form class="form" onsubmit={submit} novalidate>
			<fieldset class="kinds">
				<legend>Type</legend>
				<div class="kind-row">
					{#each FEEDBACK_KINDS as [value, label] (value)}
						<label class="kind-opt" class:active={kind === value}>
							<input type="radio" name="feedback-kind" {value} bind:group={kind} />
							<span>{label}</span>
						</label>
					{/each}
				</div>
			</fieldset>

			<label class="field">
				Message
				<textarea
					class="input"
					rows="5"
					minlength="10"
					maxlength="1500"
					required
					bind:value={message}
					placeholder="What happened, or what would help?"
				></textarea>
			</label>

			<label class="field">
				Email or handle <span class="muted">(optional)</span>
				<input class="input" type="text" maxlength="120" bind:value={contact} placeholder="Only if you want a reply" />
			</label>

			{#if error}
				<p class="err" role="alert">
					{error}
					<a href="https://github.com/uplbtools/gradesim/issues/new" target="_blank" rel="noopener">Open GitHub Issues</a>
				</p>
			{/if}

			<div class="actions">
				<button class="btn btn-primary" type="submit" disabled={sending}>
					{sending ? 'Sending' : 'Send feedback'}
				</button>
				<button class="btn btn-secondary" type="button" onclick={close}>Cancel</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	dialog {
		width: min(520px, calc(100vw - 24px));
		max-height: calc(100dvh - 24px);
		padding: 20px;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--bg-elevated);
		color: var(--body);
	}

	dialog::backdrop {
		background: hsl(0 0% 0% / 0.55);
	}

	.dlg-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
	}

	.dlg-head h2 {
		font-size: 1.2rem;
	}

	.dlg-head p {
		margin-top: 4px;
		font-size: 0.88rem;
	}

	.close {
		width: 44px;
		padding: 0;
		flex-shrink: 0;
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 16px;
	}

	.kinds {
		border: 0;
		padding: 0;
		margin: 0;
	}

	.kinds legend {
		font-size: 0.88rem;
		font-weight: 600;
		color: var(--ink);
		margin-bottom: 8px;
	}

	.kind-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.kind-opt {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 4px 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--bg-card);
		color: var(--body);
		font-weight: 600;
		font-size: 0.88rem;
		cursor: pointer;
	}

	.kind-opt input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.kind-opt.active {
		border-color: var(--brand);
		background: var(--brand-tint);
		color: var(--brand);
	}

	.kind-opt:has(input:focus-visible) {
		outline: 2px solid var(--brand);
		outline-offset: 2px;
	}

	textarea.input {
		min-height: 112px;
		padding: 10px 12px;
		resize: vertical;
		font: inherit;
	}

	.err {
		font-size: 0.88rem;
		color: var(--bad);
	}

	.err a {
		margin-left: 6px;
		color: inherit;
	}

	.receipt {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 16px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 4px;
	}
</style>
