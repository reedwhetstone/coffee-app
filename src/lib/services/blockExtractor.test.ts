import { describe, expect, it } from 'vitest';
import type { UIBlock } from '$lib/types/genui';
import {
	buildSearchDataCache,
	buildSearchDataCacheThroughPart,
	extractBlockFromPart,
	extractCanvasMutationsFromPart
} from './blockExtractor';

const rankedCoffees = [
	{ id: 11, name: 'Ethiopia Hambela', rank: 1, rank_basis: 'Purveyor Score 92, exceptional' },
	{ id: 12, name: 'Yemen Haraz', rank: 2, rank_basis: 'Purveyor Score 88, excellent' }
];

const marketSignals = [
	{
		catalogId: 42,
		name: 'Kenya Gichathaini',
		signalType: 'below_market',
		market: 'wholesale',
		currentPriceLb: 6.25,
		evidence: {
			discount_vs_median_pct: -14.2,
			segment_median: 7.28,
			price_percentile_in_segment: 18
		}
	}
];

function rankPart() {
	return {
		type: 'tool-catalog_rank',
		toolName: 'catalog_rank',
		state: 'output-available',
		output: { coffees: rankedCoffees, objective: 'premium', caveats: [] }
	};
}

function marketSignalsPart() {
	return {
		type: 'tool-market_signals',
		toolName: 'market_signals',
		state: 'output-available',
		output: { data: marketSignals, meta: { asOf: '2026-07-06' } }
	};
}

// Two distinct signals for the same lot (catalogId 42): a below_market and a
// 7d price_drop. The presentation cache must keep both rather than collapsing.
function multiMarketSignalsPart() {
	return {
		type: 'tool-market_signals',
		toolName: 'market_signals',
		state: 'output-available',
		output: {
			data: [
				marketSignals[0],
				{
					catalogId: 42,
					name: 'Kenya Gichathaini',
					signalType: 'price_drop',
					market: 'wholesale',
					signalWindow: '7d',
					currentPriceLb: 6.1,
					evidence: {
						own_trailing_median: 6.9,
						drop_vs_own_median_pct: -11.6,
						own_trailing_window: '7d'
					}
				}
			],
			meta: { asOf: '2026-07-06' }
		}
	};
}

describe('blockExtractor catalog_rank support', () => {
	it('renders catalog_rank output as coffee cards', () => {
		const block = extractBlockFromPart(rankPart());

		expect(block).toMatchObject({ type: 'coffee-cards', data: rankedCoffees });
	});

	it('suppresses raw catalog_rank output when present_results is in the message', () => {
		const block = extractBlockFromPart(rankPart(), { hasPresentResults: true });

		expect(block).toBeNull();
	});

	it('caches catalog_rank items for present_results merging', () => {
		const cache = buildSearchDataCache([rankPart()]);

		expect(cache.get('catalog_rank')?.get(11)).toMatchObject({ name: 'Ethiopia Hambela' });
	});

	it('builds an annotated coffee-cards block from a catalog_rank presentation', () => {
		const cache = buildSearchDataCache([rankPart()]);
		const presentPart = {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: {
				presentation: {
					source_tool: 'catalog_rank',
					layout: 'grid',
					items: [
						{ id: 11, annotation: 'Top of the index right now', highlight: true },
						{ id: 12, annotation: 'Rare origin worth a look' }
					]
				}
			}
		};

		const block = extractBlockFromPart(presentPart, {
			searchDataCache: cache,
			hasPresentResults: true
		});

		expect(block).toMatchObject({
			type: 'coffee-cards',
			layout: 'grid',
			annotations: [
				{ id: 11, annotation: 'Top of the index right now', highlight: true },
				{ id: 12, annotation: 'Rare origin worth a look', highlight: undefined }
			]
		});
	});

	it('merges items from multiple messages into one cache (conversation-wide present_results)', () => {
		const olderPart = {
			...rankPart(),
			output: {
				coffees: [{ id: 99, name: 'Older Search Result' }],
				objective: 'value',
				caveats: []
			}
		};
		const cache = buildSearchDataCache([olderPart, rankPart()]);

		expect(cache.get('catalog_rank')?.get(99)).toMatchObject({ name: 'Older Search Result' });
		expect(cache.get('catalog_rank')?.get(11)).toMatchObject({ name: 'Ethiopia Hambela' });
	});

	it('builds causal per-part caches without seeing later results in the same message', () => {
		const priorPart = {
			...rankPart(),
			output: {
				coffees: [{ id: 99, name: 'Prior Search Result' }],
				objective: 'value',
				caveats: []
			}
		};
		const presentPart = {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: {
				presentation: {
					source_tool: 'catalog_rank',
					layout: 'grid',
					items: [{ id: 11, annotation: 'This ID only appears later in the same message' }]
				}
			}
		};
		const laterPart = rankPart();
		const messages = [{ parts: [priorPart] }, { parts: [presentPart, laterPart] }];

		const presentCache = buildSearchDataCacheThroughPart(messages, 1, 0);
		expect(presentCache.get('catalog_rank')?.get(99)).toMatchObject({
			name: 'Prior Search Result'
		});
		expect(presentCache.get('catalog_rank')?.has(11)).toBe(false);

		const block = extractBlockFromPart(presentPart, {
			searchDataCache: presentCache,
			hasPresentResults: true
		});
		expect(block).toMatchObject({ type: 'error', data: { retryable: false } });

		const laterCache = buildSearchDataCacheThroughPart(messages, 1, 1);
		expect(laterCache.get('catalog_rank')?.get(11)).toMatchObject({ name: 'Ethiopia Hambela' });
	});
});

describe('action-card execution identity', () => {
	const actionPart = (executionId?: string) => ({
		type: 'tool-add_bean_to_inventory',
		toolName: 'add_bean_to_inventory',
		toolCallId: 'tool-1',
		state: 'output-available',
		output: {
			action_card: {
				executionId,
				actionType: 'add_bean_to_inventory',
				summary: 'Add bean',
				fields: [],
				status: 'proposed'
			}
		}
	});

	it('does not invent an ID for a restored pre-migration card', () => {
		const block = extractBlockFromPart(actionPart(), {
			messageId: 'assistant-original',
			allowExecutionIdSynthesis: false
		});
		expect(block?.type).toBe('action-card');
		if (block?.type === 'action-card') expect(block.data.executionId).toBeUndefined();
	});

	it('preserves an ID that was persisted by a post-migration live proposal', () => {
		const block = extractBlockFromPart(actionPart('assistant-original:tool-1'), {
			messageId: 'different-storage-id',
			allowExecutionIdSynthesis: false
		});
		expect(block?.type).toBe('action-card');
		if (block?.type === 'action-card') {
			expect(block.data.executionId).toBe('assistant-original:tool-1');
		}
	});

	it('keeps a planned-reference confirmation bound to its hidden change set', () => {
		const changes = {
			temperatureAdjustments: [
				{ kind: 'bean_temperature', startMilliseconds: 300000, endMilliseconds: 420000, delta: 3 }
			]
		};
		const block = extractBlockFromPart(
			{
				type: 'tool-save_generated_reference_profile',
				toolName: 'save_generated_reference_profile',
				toolCallId: 'save-plan',
				state: 'output-available',
				output: {
					action_card: {
						actionType: 'create_generated_reference',
						summary: 'Save planned reference',
						fields: [
							{
								key: 'changes',
								label: 'Machine-readable changes',
								value: changes,
								type: 'hidden',
								editable: false
							}
						],
						status: 'proposed'
					}
				}
			},
			{ messageId: 'assistant-plan' }
		);

		expect(block).toMatchObject({
			type: 'action-card',
			data: {
				executionId: 'assistant-plan:save-plan',
				actionType: 'create_generated_reference',
				fields: [{ key: 'changes', value: changes, editable: false }]
			}
		});
	});
});

describe('blockExtractor market_signals support', () => {
	it('renders raw market_signals output as a table', () => {
		const block = extractBlockFromPart(marketSignalsPart());

		expect(block).toMatchObject({
			type: 'data-table',
			data: {
				rows: [
					{
						id: 42,
						signal: 'Below market',
						lot: 'Kenya Gichathaini',
						market: 'wholesale',
						price: '$6.25/lb'
					}
				]
			}
		});
	});

	it('suppresses raw market_signals output when present_results is in the message', () => {
		const block = extractBlockFromPart(marketSignalsPart(), { hasPresentResults: true });

		expect(block).toBeNull();
	});

	it('caches market_signals by catalogId for present_results merging', () => {
		const cache = buildSearchDataCache([marketSignalsPart()]);

		// Signals for a lot are stored as an array so multiple rows per lot survive.
		expect(cache.get('market_signals')?.get(42)).toMatchObject([{ name: 'Kenya Gichathaini' }]);
	});

	it('preserves multiple distinct signals for the same lot in a presentation', () => {
		const cache = buildSearchDataCache([multiMarketSignalsPart()]);
		const presentPart = {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: {
				presentation: {
					source_tool: 'market_signals',
					layout: 'grid',
					items: [{ id: 42, annotation: 'Two live signals on this lot' }]
				}
			}
		};

		const block = extractBlockFromPart(presentPart, {
			searchDataCache: cache,
			hasPresentResults: true
		});

		expect(block).toMatchObject({
			type: 'data-table',
			data: {
				rows: [
					{ id: 42, signal: 'Below market', note: 'Two live signals on this lot' },
					{ id: 42, signal: 'Price drop', note: 'Two live signals on this lot' }
				]
			}
		});
	});

	it('builds an annotated table from a market_signals presentation', () => {
		const cache = buildSearchDataCache([marketSignalsPart()]);
		const presentPart = {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: {
				presentation: {
					source_tool: 'market_signals',
					layout: 'grid',
					items: [{ id: 42, annotation: 'Best wholesale value signal right now' }]
				}
			}
		};

		const block = extractBlockFromPart(presentPart, {
			searchDataCache: cache,
			hasPresentResults: true
		});

		expect(block).toMatchObject({
			type: 'data-table',
			data: {
				rows: [
					{
						id: 42,
						note: 'Best wholesale value signal right now'
					}
				]
			}
		});
	});
});

describe('blockExtractor present_results cache misses', () => {
	function missPart() {
		return {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: {
				presentation: {
					source_tool: 'catalog_rank',
					layout: 'grid',
					canvas_layout: 'dashboard',
					items: [{ id: 555, annotation: 'Not in any search result' }]
				}
			}
		};
	}

	it('returns a visible error block instead of failing silently', () => {
		const block = extractBlockFromPart(missPart(), {
			searchDataCache: buildSearchDataCache([rankPart()]),
			hasPresentResults: true
		});

		expect(block).toMatchObject({ type: 'error', data: { retryable: false } });
	});

	it('produces no canvas mutations for a cache-miss error block', () => {
		const block = extractBlockFromPart(missPart(), {
			searchDataCache: buildSearchDataCache([rankPart()]),
			hasPresentResults: true
		});
		const mutations = extractCanvasMutationsFromPart(missPart(), block, 'msg-1');

		expect(mutations).toBeNull();
	});

	it('still honors canvas_action clear when the block is missing', () => {
		const clearPart = {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: {
				presentation: {
					source_tool: 'catalog_rank',
					layout: 'grid',
					canvas_action: 'clear',
					items: [{ id: 555 }]
				}
			}
		};
		const mutations = extractCanvasMutationsFromPart(clearPart, null, 'msg-1');

		expect(mutations).toEqual([{ type: 'clear' }]);
	});
});

describe('blockExtractor canvas_title plumbing', () => {
	const block: UIBlock = { type: 'coffee-cards', version: 1, data: [] };

	function presentPart(presentation: Record<string, unknown>) {
		return {
			type: 'tool-present_results',
			toolName: 'present_results',
			state: 'output-available',
			output: { presentation: { source_tool: 'catalog_rank', items: [{ id: 1 }], ...presentation } }
		};
	}

	it('attaches a trimmed AI title to a replace mutation', () => {
		const mutations = extractCanvasMutationsFromPart(
			presentPart({ canvas_action: 'replace', canvas_title: '  Ethiopia naturals  ' }),
			block,
			'msg-1'
		);

		expect(mutations).toEqual([
			{ type: 'replace', blocks: [{ block, messageId: 'msg-1', title: 'Ethiopia naturals' }] }
		]);
	});

	it('attaches a title to an add mutation', () => {
		const mutations = extractCanvasMutationsFromPart(
			presentPart({ canvas_action: 'add', canvas_title: 'Espresso roasts' }),
			block,
			'msg-2'
		);

		expect(mutations?.[0]).toEqual({
			type: 'add',
			block,
			messageId: 'msg-2',
			title: 'Espresso roasts'
		});
	});

	it('leaves title undefined when canvas_title is absent or blank', () => {
		const mutations = extractCanvasMutationsFromPart(
			presentPart({ canvas_action: 'add', canvas_title: '   ' }),
			block,
			'msg-3'
		);

		expect(mutations?.[0]).toMatchObject({ type: 'add', title: undefined });
	});
});

describe('blockExtractor tool step failures', () => {
	it('names the step that did not complete instead of repeating the server error text', () => {
		const block = extractBlockFromPart(
			{
				type: 'tool-reference_profiles',
				toolCallId: 'reference-call',
				state: 'output-error',
				errorText: 'AI response failed'
			},
			{ turnHasOutcome: true }
		);

		expect(block).toEqual({
			type: 'error',
			version: 1,
			data: {
				message: "The reference profiles step didn't complete.",
				retryable: true,
				severity: 'notice'
			}
		});
	});

	it('describes a failed canvas presentation in plain terms', () => {
		const block = extractBlockFromPart(
			{
				type: 'tool-present_results',
				state: 'output-error',
				errorText: 'AI response failed'
			},
			{ turnHasOutcome: true }
		);

		expect(block).toMatchObject({
			data: { message: "Results couldn't be added to the canvas.", severity: 'notice' }
		});
	});

	it('keeps the error treatment when the reply has nothing but the failed step', () => {
		const part = {
			type: 'tool-reference_profiles',
			toolCallId: 'reference-call',
			state: 'output-error',
			errorText: 'AI response failed'
		};
		const expected = {
			type: 'error',
			version: 1,
			data: { message: "The reference profiles step didn't complete.", retryable: true }
		};

		expect(extractBlockFromPart(part)).toEqual(expected);
		expect(extractBlockFromPart(part, { turnHasOutcome: false })).toEqual(expected);
	});
});

describe('blockExtractor present_ui validation errors', () => {
	const errorPart = {
		type: 'tool-present_ui',
		toolName: 'present_ui',
		state: 'output-available',
		output: { error: 'Invalid layout', issues: [{ path: 'root', message: 'Required' }] }
	};

	it('does not render a canvas block for a present_ui error the model will retry', () => {
		expect(extractBlockFromPart(errorPart)).toBeNull();
	});

	it('emits no canvas mutation for a present_ui error', () => {
		expect(
			extractCanvasMutationsFromPart(errorPart, extractBlockFromPart(errorPart), 'msg-1')
		).toBeNull();
	});
});

describe('Cherry tasting answers', () => {
	it('no longer draws a chart from model-written scores', () => {
		expect(
			extractBlockFromPart({
				type: 'tool-bean_tasting_notes',
				toolName: 'bean_tasting_notes',
				state: 'output-available',
				output: {
					bean_info: { id: 7, name: 'Kenya' },
					filter_applied: 'both',
					radar_data: { body: 3, flavor: 4, acidity: 5, sweetness: 2, fragrance_aroma: 4 }
				}
			})
		).toBeNull();
	});
});
