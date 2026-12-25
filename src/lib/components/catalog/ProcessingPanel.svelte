<script lang="ts">
	import { processingFacts } from '$lib/catalog/processingFacts';
	import LockedNotice from '$lib/components/catalog/filters/LockedNotice.svelte';
	import { formatSourceName } from '$lib/utils/formatters';

	/**
	 * How a coffee was processed, as facts, then a short summary. `access` says why a detail can
	 * be missing: `full` rows carry every field, `locked` viewers receive only the method, and
	 * `partial` rows come from a surface that did not load the details for an entitled viewer.
	 */
	let { coffee, access }: { coffee: unknown; access: 'full' | 'partial' | 'locked' } = $props();

	let facts = $derived(processingFacts(coffee));
	let supplier = $derived(
		formatSourceName((coffee as { source?: string | null } | null)?.source ?? '') || 'supplier'
	);
	let rows = $derived(
		[
			{ label: 'Method', value: facts.method },
			{ label: 'Decaf method', value: facts.decafMethod },
			{ label: 'Fermentation', value: facts.fermentation },
			{ label: 'Fermentation time', value: facts.fermentationTime },
			{ label: 'Drying', value: facts.drying },
			{ label: 'Added ingredients', value: facts.added }
		].filter((row) => row.value !== null)
	);
	let onlyMethod = $derived(rows.length === 1 && facts.method !== null);
	// Only a listing Purveyors has read can show that the supplier left something out.
	let missingNote = $derived.by(() => {
		if (rows.length === 0) {
			return access === 'full' && facts.listingRead
				? 'The supplier does not say how this coffee was processed.'
				: 'No processing details are recorded for this coffee yet.';
		}
		if (access !== 'full' || !onlyMethod) return null;
		return facts.listingRead
			? 'The supplier gives only the method.'
			: 'Only the method is recorded for this coffee so far.';
	});

	const detailsLock = {
		reason: 'Members see fermentation, drying and added ingredients when the supplier states them.',
		href: '/subscription',
		action: 'See membership'
	};
</script>

<section class="rounded-lg border border-line bg-surface-panel p-4" aria-label="Processing">
	<h3 class="text-xs font-semibold text-muted">Processing</h3>
	{#if rows.length > 0}
		<dl class="mt-3 space-y-2">
			{#each rows as row (row.label)}
				<div class="grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-3">
					<dt class="text-xs text-muted">{row.label}</dt>
					<dd class="text-sm font-medium text-ink">{row.value}</dd>
				</div>
			{/each}
		</dl>
	{/if}
	{#if access === 'locked'}
		{#if rows.length === 0}
			<p class="mt-2 text-sm text-muted">No processing method is listed for this coffee.</p>
		{/if}
		<div class="mt-4 border-t border-line pt-3"><LockedNotice lock={detailsLock} /></div>
	{:else if facts.summary}
		<div class={rows.length > 0 ? 'mt-4 border-t border-line pt-4' : 'mt-2'}>
			<p class="text-sm leading-relaxed text-ink">{facts.summary}</p>
			<p class="mt-1.5 text-xs text-muted">Summarized from the {supplier} listing</p>
		</div>
	{:else if missingNote}
		<p class="mt-2 text-sm text-muted">{missingNote}</p>
	{/if}
</section>
