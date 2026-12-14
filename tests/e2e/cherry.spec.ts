import { test, expect } from './fixtures';

const workspaceId = '11111111-1111-4111-8111-111111111111';

test('compare shortlist and notes survive reload and Cherry can render the next-turn UI', async ({
	page
}) => {
	await page.route('**/api/chat', async (route) => {
		const events = [
			{ type: 'start', messageId: 'e2e-answer' },
			{ type: 'start-step' },
			{ type: 'tool-input-start', toolCallId: 'present-1', toolName: 'present_ui' },
			{ type: 'tool-input-available', toolCallId: 'present-1', toolName: 'present_ui', input: {} },
			{
				type: 'tool-output-available',
				toolCallId: 'present-1',
				output: {
					ui: {
						title: 'Shortlist review',
						root: {
							type: 'text',
							props: { text: 'Cherry saw your shortlist and notes.', variant: 'body' }
						}
					}
				}
			},
			{ type: 'text-start', id: 'answer-text' },
			{ type: 'text-delta', id: 'answer-text', delta: 'I reviewed the sourcing brief.' },
			{ type: 'text-end', id: 'answer-text' },
			{ type: 'finish' }
		];
		await route.fulfill({
			status: 200,
			headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
			body:
				events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n'
		});
	});

	const ready = page.waitForResponse((r) => r.url().endsWith('/api/memory'));
	await page.goto('/chat');
	await ready;
	const composer = page.getByRole('textbox', { name: /message cherry/i });
	await expect(composer).toBeEnabled();
	await composer.fill('/compare 1 2');
	await composer.press('Enter');
	await expect(page.getByRole('button', { name: /canvas 1/i })).toBeVisible();
	await page.getByRole('button', { name: /canvas 1/i }).click();

	const canvas = page.getByRole('region', { name: 'Canvas' });
	await expect(canvas.getByText('Brazil Lot').first()).toBeVisible();
	await expect(canvas.getByText('Guatemala Lot').first()).toBeVisible();
	const checklist = canvas.getByTestId('ui-checklist');
	const note = 'Cup Brazil first; confirm Guatemala availability.';
	const canvasSave = page.waitForResponse(
		async (response) =>
			response.url().endsWith('/api/workspaces/' + workspaceId + '/canvas') &&
			response.ok() &&
			(await response.text()).includes(note)
	);
	await checklist.getByRole('checkbox', { name: /Brazil Lot/ }).check();
	await canvas.getByLabel('Decision notes').fill(note);
	await composer.focus();
	await canvasSave;
	await page.reload();
	await expect(page.getByRole('button', { name: /canvas 1/i })).toBeVisible();
	await page.getByRole('button', { name: /canvas 1/i }).click();
	const restoredCanvas = page.getByRole('region', { name: 'Canvas' });
	await expect(
		restoredCanvas.getByTestId('ui-checklist').getByRole('checkbox').first()
	).toBeChecked();
	await expect(restoredCanvas.getByLabel('Decision notes')).toHaveValue(
		'Cup Brazil first; confirm Guatemala availability.'
	);

	const requestSent = page.waitForRequest((request) => request.url().endsWith('/api/chat'));
	await page.getByRole('textbox', { name: /message cherry/i }).fill('Review my shortlist.');
	await page.getByRole('button', { name: 'Send message' }).click();
	const description = (await requestSent).postDataJSON().workspaceContext.canvasDescription;
	expect(description).toContain('Shortlist: 1/2 done (open: Guatemala Lot)');
	expect(description).toContain('Cup Brazil first');
	await restoredCanvas.getByRole('button', { name: 'Shortlist review', exact: true }).click();
	await expect(restoredCanvas.getByText('Cherry saw your shortlist and notes.')).toBeVisible();
});
