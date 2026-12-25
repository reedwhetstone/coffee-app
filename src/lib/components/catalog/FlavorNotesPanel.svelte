<script lang="ts">
	import { flavorFamilies, flavorNotesOf, flavorPassagesOf } from '$lib/catalog/flavorNotes';
	import LockedNotice from '$lib/components/catalog/filters/LockedNotice.svelte';
	import { formatSourceName } from '$lib/utils/formatters';

	/**
	 * A coffee's flavor notes by family, above the supplier's own sentences. `locked` viewers do
	 * not receive the sentences; for anyone else a missing sentence is simply left out.
	 */
	let {
		coffee,
		locked,
		title = 'Flavor notes',
		surfaceClass = 'border border-line bg-surface-panel'
	}: { coffee: unknown; locked: boolean; title?: string; surfaceClass?: string } = $props();

	let notes = $derived(flavorNotesOf(coffee));
	let families = $derived(flavorFamilies(notes ?? []));
	let passages = $derived(flavorPassagesOf(coffee));
	let supplier = $derived(
		formatSourceName((coffee as { source?: string | null } | null)?.source ?? '') || 'Supplier'
	);

	const wordsLock = {
		reason: "Members read the supplier's own words behind these notes.",
		href: '/subscription',
		action: 'See membership'
	};
</script>

<section class="rounded-lg p-4 @container {surfaceClass}" aria-label={title}>
	<h3 class="text-xs font-semibold text-muted">{title}</h3>
	{#if notes === null}
		<p class="mt-2 text-sm text-muted">No flavor notes are recorded for this coffee yet.</p>
	{:else if families.length === 0}
		<p class="mt-2 text-sm text-muted">The supplier's listing does not name any flavors.</p>
	{:else}
		<dl class="mt-3 space-y-2.5">
			{#each families as { family, notes: members } (family.label)}
				<div class="grid gap-x-3 gap-y-1 @md:grid-cols-[7.5rem_minmax(0,1fr)] @md:items-baseline">
					<dt class="text-xs text-muted">{family.label}</dt>
					<dd class="flex flex-wrap gap-1.5">
						{#each members as note (note.code)}
							<span
								class="inline-flex items-center gap-2 rounded-full border border-line bg-surface-canvas px-3 py-1 text-sm font-medium text-ink"
							>
								<span class="h-2 w-2 shrink-0 rounded-full {family.dot}" aria-hidden="true"></span>
								{note.label}
							</span>
						{/each}
					</dd>
				</div>
			{/each}
		</dl>
		{#if passages.length > 0}
			<figure class="mt-4 border-t border-line pt-4">
				<blockquote class="space-y-2 break-words text-sm leading-relaxed text-muted">
					{#each passages as passage}
						<p>
							“{#each passage.segments as segment}{#if segment.code}<strong
										class="font-semibold text-ink">{segment.text}</strong
									>{:else}{segment.text}{/if}{/each}”
						</p>
					{/each}
				</blockquote>
				<figcaption class="mt-1.5 text-xs text-muted">{supplier}</figcaption>
			</figure>
		{:else if locked}
			<div class="mt-4 border-t border-line pt-3"><LockedNotice lock={wordsLock} /></div>
		{/if}
	{/if}
</section>
