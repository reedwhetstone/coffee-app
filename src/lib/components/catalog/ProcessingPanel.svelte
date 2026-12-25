<script lang="ts">
	import { processingFacts } from '$lib/catalog/processingFacts';
	import LockedNotice from '$lib/components/catalog/filters/LockedNotice.svelte';
	import { formatSourceName } from '$lib/utils/formatters';

	/**
	 * How a coffee was processed, as facts, then a short summary. Visitors and free accounts
	 * receive only the method, so `canReadDetails` says which kind of empty this is.
	 */
	let { coffee, canReadDetails }: { coffee: unknown; canReadDetails: boolean } = $props();

	let facts = $derived(processingFacts(coffee));
	let supplier = $derived(
		formatSourceName((coffee as { source?: string | null } | null)?.source ?? '') || 'the supplier'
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
	let onlyMethod = $derived(rows.length === 1 && facts.method !== null && !facts.summary);

	const detailsLock = {
		reason: 'Members see fermentation, drying and added ingredients when the supplier states them.',
		href: '/subscription',
		action: 'See membership'
	};
</script>

<section
	class="rounded-lg border border-line bg-surface-panel p-4 @container"
	aria-label="Processing"
>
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
	{#if !canReadDetails}
		{#if rows.length === 0}
			<p class="mt-2 text-sm text-muted">No processing method is listed for this coffee.</p>
		{/if}
		<div class="mt-4 border-t border-line pt-3"><LockedNotice lock={detailsLock} /></div>
	{:else if facts.summary}
		<div class="mt-4 border-t border-line pt-4">
			<p class="text-sm leading-relaxed text-ink">{facts.summary}</p>
			<p class="mt-1.5 text-xs text-muted">Summarized from the {supplier} listing</p>
		</div>
	{:else if rows.length === 0}
		<p class="mt-2 text-sm text-muted">The supplier does not say how this coffee was processed.</p>
	{:else if onlyMethod}
		<p class="mt-3 text-sm text-muted">The supplier gives only the method.</p>
	{/if}
</section>
