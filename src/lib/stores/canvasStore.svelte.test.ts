import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UIBlock } from '$lib/types/genui';

type CanvasModule = typeof import('./canvasStore.svelte');

async function loadCanvasStore(): Promise<CanvasModule> {
	vi.resetModules();
	return import('./canvasStore.svelte');
}

function cards(id: number): UIBlock {
	return { type: 'coffee-cards', version: 1, data: [{ id } as never] };
}

describe('canvasStore pinning', () => {
	it('keeps a completed action linked to its turn across an agent follow-up replacement', async () => {
		const { canvasStore } = await loadCanvasStore();
		canvasStore.dispatch({
			type: 'add',
			messageId: 'first-answer',
			block: {
				type: 'action-card',
				version: 1,
				data: {
					executionId: 'first-answer:inventory',
					actionType: 'add_bean_to_inventory',
					summary: 'Add bean',
					fields: [],
					status: 'proposed'
				}
			}
		});
		const actionId = canvasStore.blocks[0].id;
		canvasStore.dispatch({
			type: 'update-action',
			blockId: actionId,
			data: { status: 'success', result: { id: 4135 } }
		});
		canvasStore.dispatch(
			{ type: 'replace', blocks: [{ block: cards(2), messageId: 'follow-up' }] },
			'agent'
		);
		expect(canvasStore.getBlocksForMessage('first-answer')[0]).toMatchObject({
			id: actionId,
			block: { data: { status: 'success', result: { id: 4135 } } }
		});
		expect(canvasStore.blocks.some((block) => block.messageId === 'follow-up')).toBe(true);
	});
	it('persists completed action status in block state across a store remount snapshot', async () => {
		const { canvasStore } = await loadCanvasStore();
		canvasStore.dispatch({
			type: 'add',
			messageId: 'assistant-1',
			block: {
				type: 'action-card',
				version: 1,
				data: {
					executionId: 'assistant-1:tool-1',
					actionType: 'record_sale',
					summary: 'Record sale',
					fields: [],
					status: 'proposed'
				}
			}
		});
		const blockId = canvasStore.blocks[0].id;
		canvasStore.dispatch({
			type: 'update-action',
			blockId,
			data: { status: 'success', result: { id: 9 } }
		});
		expect(canvasStore.blocks[0].block).toMatchObject({
			data: { executionId: 'assistant-1:tool-1', status: 'success', result: { id: 9 } }
		});
	});
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it('keeps chronological order when a block is pinned', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		canvasStore.dispatch({ type: 'add', block: cards(3), messageId: 'm3' });

		// Pin the middle block; it should jump to the front.
		const middle = canvasStore.blocks[1];
		canvasStore.dispatch({ type: 'pin', blockId: middle.id });

		const order = canvasStore.visibleBlocks.map((b) => b.messageId);
		expect(order).toEqual(['m1', 'm2', 'm3']);
	});

	it('keeps pinned blocks and drops the rest on clear', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		canvasStore.dispatch({ type: 'pin', blockId: canvasStore.blocks[0].id });

		canvasStore.clearAll();

		expect(canvasStore.blocks.map((b) => b.messageId)).toEqual(['m1']);
	});

	it('drops pinned blocks on a full reset for workspace restore', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		const pinnedBlockId = canvasStore.blocks[0].id;
		canvasStore.dispatch({ type: 'pin', blockId: pinnedBlockId });
		canvasStore.dispatch({ type: 'layout', layout: 'dashboard' });

		canvasStore.resetAll();

		expect(canvasStore.blocks).toEqual([]);
		expect(canvasStore.focusBlockId).toBeNull();
		expect(canvasStore.layout).toBe('focus');
		expect(canvasStore.getMessageIdForBlock(pinnedBlockId)).toBeUndefined();
	});

	it('carries an AI title onto an added block', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({
			type: 'add',
			block: cards(1),
			messageId: 'm1',
			title: 'Ethiopia naturals'
		});

		expect(canvasStore.blocks[0].title).toBe('Ethiopia naturals');
	});

	it('durably removes one block without minimizing or clearing its siblings', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		const removedBlockId = canvasStore.blocks[0].id;

		canvasStore.dispatch({ type: 'remove', blockId: removedBlockId });

		expect(canvasStore.blocks.map((block) => block.messageId)).toEqual(['m2']);
		expect(canvasStore.getMessageIdForBlock(removedBlockId)).toBeUndefined();
	});

	it('chooses the next item in chronological order after removal', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		canvasStore.dispatch({ type: 'add', block: cards(3), messageId: 'm3' });
		const pinned = canvasStore.blocks[1];
		canvasStore.dispatch({ type: 'pin', blockId: pinned.id });
		canvasStore.dispatch({ type: 'focus', blockId: pinned.id });

		expect(canvasStore.visibleBlocks.map((block) => block.messageId)).toEqual(['m1', 'm2', 'm3']);

		canvasStore.dispatch({ type: 'remove', blockId: pinned.id });

		expect(canvasStore.focusedBlock?.messageId).toBe('m3');
	});
});

describe('canvasStore layout lock', () => {
	it('keeps an explicitly chosen layout when new blocks are added', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'layout', layout: 'stack' });

		// AI injects more content — the chosen view must survive.
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		canvasStore.dispatch({ type: 'add', block: cards(3), messageId: 'm3' });

		expect(canvasStore.layout).toBe('stack');
	});

	it('does not change layout when focusing a block', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'layout', layout: 'dashboard' });
		canvasStore.dispatch({ type: 'focus', blockId: canvasStore.blocks[0].id });

		expect(canvasStore.layout).toBe('dashboard');
	});

	it('resumes auto-layout after a clear', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'layout', layout: 'stack' });
		canvasStore.clearAll();
		// Two unpinned adds → auto-detect picks comparison again.
		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });

		expect(canvasStore.layout).toBe('comparison');
	});

	it('keeps the current layout when content is added after a window is locked', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		expect(canvasStore.layout).toBe('focus');
		canvasStore.dispatch({ type: 'pin', blockId: canvasStore.blocks[0].id });

		canvasStore.dispatch({ type: 'add', block: cards(2), messageId: 'm2' });
		canvasStore.dispatch({ type: 'add', block: cards(3), messageId: 'm3' });

		expect(canvasStore.layout).toBe('focus');
	});

	it('keeps the current layout when content is replaced around a locked window', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'pin', blockId: canvasStore.blocks[0].id });

		canvasStore.dispatch({
			type: 'replace',
			blocks: [
				{ block: cards(2), messageId: 'm2' },
				{ block: cards(3), messageId: 'm3' }
			]
		});

		expect(canvasStore.layout).toBe('focus');
		expect(canvasStore.blocks.map((b) => b.messageId)).toEqual(['m1', 'm2', 'm3']);
	});
});

describe('canvasStore agent layout suggestions (lock)', () => {
	it('applies an agent layout suggestion when nothing is owned or locked', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'layout', layout: 'dashboard', source: 'agent' });

		expect(canvasStore.layout).toBe('dashboard');
	});

	it('ignores an agent layout suggestion once the user has chosen a layout', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'layout', layout: 'stack' }); // user choice
		canvasStore.dispatch({ type: 'layout', layout: 'dashboard', source: 'agent' });

		expect(canvasStore.layout).toBe('stack');
	});

	it('ignores an agent layout suggestion when any window is locked', async () => {
		const { canvasStore } = await loadCanvasStore();

		canvasStore.dispatch({ type: 'add', block: cards(1), messageId: 'm1' });
		canvasStore.dispatch({ type: 'pin', blockId: canvasStore.blocks[0].id }); // lock
		const before = canvasStore.layout;
		canvasStore.dispatch({ type: 'layout', layout: 'dashboard', source: 'agent' });

		expect(canvasStore.layout).toBe(before);
	});
});

describe('incoming evidence selection', () => {
	it('retains the active scene and all proposals on agent replace/clear, while explicit user clear still works', async () => {
		const { canvasStore } = await loadCanvasStore();
		canvasStore.resetAll();
		canvasStore.dispatch({
			type: 'add',
			messageId: 'proposal',
			block: {
				type: 'action-card',
				version: 1,
				data: {
					executionId: 'proposal:key',
					actionType: 'record_sale',
					summary: 'Sale',
					fields: [],
					status: 'proposed'
				}
			}
		});
		const proposal = canvasStore.blocks[0];
		canvasStore.dispatch({
			type: 'add',
			messageId: 'selected',
			block: { type: 'coffee-cards', version: 1, data: [] }
		});
		const selected = canvasStore.focusBlockId;
		canvasStore.dispatch(
			{
				type: 'replace',
				blocks: [{ messageId: 'new', block: { type: 'coffee-cards', version: 1, data: [] } }]
			},
			'agent'
		);
		expect(canvasStore.blocks).toHaveLength(3);
		expect(canvasStore.focusBlockId).toBe(selected);
		canvasStore.dispatch({ type: 'clear' }, 'agent');
		expect(canvasStore.blocks).toHaveLength(2);
		expect(canvasStore.blocks.some((block) => block.id === proposal.id)).toBe(true);
		expect(canvasStore.focusBlockId).toBe(selected);
		canvasStore.clearAll();
		expect(canvasStore.isEmpty).toBe(true);
	});
});

it('retains an executing proposal through slash clear, remove, and replace until its outcome arrives', async () => {
	const { canvasStore } = await loadCanvasStore();
	canvasStore.dispatch({
		type: 'add',
		messageId: 'action',
		block: {
			type: 'action-card',
			version: 1,
			data: {
				executionId: 'action:key',
				actionType: 'record_sale',
				summary: 'Sale',
				fields: [],
				status: 'executing'
			}
		}
	});
	const id = canvasStore.focusBlockId!;
	canvasStore.dispatch({ type: 'add', messageId: 'other', block: cards(1) });
	canvasStore.clearAll();
	canvasStore.dispatch({ type: 'remove', blockId: id });
	canvasStore.dispatch({ type: 'replace', blocks: [] });
	expect(canvasStore.blocks.map((block) => block.id)).toEqual([id]);
	canvasStore.dispatch({
		type: 'update-action',
		blockId: id,
		data: { status: 'success', result: { id: 9 } }
	});
	expect(canvasStore.blocks[0].block).toMatchObject({
		data: { status: 'success', result: { id: 9 } }
	});
	canvasStore.clearAll();
	expect(canvasStore.isEmpty).toBe(true);
});

it.each(['success', 'failed'] as const)(
	'retains a completed %s action during an agent refresh',
	async (status) => {
		const { canvasStore } = await loadCanvasStore();
		canvasStore.dispatch({
			type: 'add',
			messageId: 'action',
			block: {
				type: 'action-card',
				version: 1,
				data: {
					executionId: `action:${status}`,
					actionType: 'record_sale',
					summary: 'Sale',
					fields: [],
					status: 'proposed'
				}
			}
		});
		const actionId = canvasStore.blocks[0].id;
		canvasStore.dispatch({ type: 'update-action', blockId: actionId, data: { status } });
		canvasStore.dispatch({ type: 'add', messageId: 'focused', block: cards(1) });

		canvasStore.dispatch({ type: 'replace', blocks: [] }, 'agent');

		expect(canvasStore.blocks.map((block) => block.messageId)).toEqual(['action', 'focused']);
	}
);

describe('set-block-state', () => {
	it('persists per-block state and seeds it on add', async () => {
		const { canvasStore: store } = await import('./canvasStore.svelte');
		store.resetAll();
		store.dispatch({
			type: 'add',
			block: { type: 'error', version: 1, data: { message: 'x' } } as never,
			messageId: 'm',
			state: { a: ['1'] }
		});
		const id = store.blocks[0].id;
		store.dispatch({ type: 'set-block-state', blockId: id, key: 'b', value: 4 });
		expect(store.blocks[0].state).toEqual({ a: ['1'], b: 4 });
		store.resetAll();
	});
});

describe('agent replace keeps views holding user state', () => {
	it('retains an unpinned ui-tree with entered state; drops one without', async () => {
		const { canvasStore } = await loadCanvasStore();
		const tree = {
			type: 'ui-tree',
			version: 1,
			data: { root: { type: 'text', props: { text: 'x' } } }
		} as never;
		canvasStore.dispatch({ type: 'add', block: tree, messageId: 'a' });
		canvasStore.dispatch({ type: 'add', block: tree, messageId: 'b' });
		canvasStore.dispatch({ type: 'add', block: tree, messageId: 'focused' });
		const [withState, without] = canvasStore.blocks.map((b) => b.id);
		canvasStore.dispatch({
			type: 'set-block-state',
			blockId: withState,
			key: 'decision-notes',
			value: 'keep me'
		});
		canvasStore.dispatch({ type: 'replace', blocks: [{ block: tree, messageId: 'c' }] }, 'agent');
		const ids = canvasStore.blocks.map((b) => b.id);
		expect(ids).toContain(withState);
		expect(ids).not.toContain(without);
		expect(canvasStore.blocks.find((b) => b.id === withState)?.state).toEqual({
			'decision-notes': 'keep me'
		});
	});
});
