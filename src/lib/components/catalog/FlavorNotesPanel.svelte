<script lang="ts">
	import {
		flavorNotesOf,
		type FlavorFields,
		type FlavorGroup,
		type FlavorNote
	} from '$lib/catalog/flavorNotes';
	import LockedNotice from '$lib/components/catalog/filters/LockedNotice.svelte';
	import { formatSourceName } from '$lib/utils/formatters';

	/**
	 * A coffee's flavor notes with the supplier's wording, which only members receive.
	 * MOCKUP: `layout` switches between the two designs under review.
	 */
	let {
		coffee,
		layout = 'passage',
		title = 'Flavor notes',
		surfaceClass = 'border border-line bg-surface-panel'
	}: {
		coffee: unknown;
		layout?: 'passage' | 'list';
		title?: string;
		surfaceClass?: string;
	} = $props();

	let fields = $derived((coffee ?? {}) as FlavorFields & { source?: string | null });
	let notes = $derived(flavorNotesOf(coffee));
	let quotes = $derived(new Map((fields.flavor_evidence ?? []).map((e) => [e.code, e.quote])));
	let supplier = $derived(formatSourceName(fields.source ?? '') || 'Supplier');
	let groups = $derived.by(() => {
		const byGroup = new Map<FlavorGroup, FlavorNote[]>();
		for (const note of notes) byGroup.set(note.group, [...(byGroup.get(note.group) ?? []), note]);
		return [...byGroup].map(([group, members]) => ({
			group,
			// "Other fruit" only makes sense in the filter, beside Berry and Citrus.
			label: group.code === 'fruit' ? 'Fruit' : group.label,
			members
		}));
	});

	let families = $derived(
		[...new Set(notes.map((note) => note.group.family))].map((family) => ({
			family,
			members: notes.filter((note) => note.group.family === family)
		}))
	);

	/** The supplier's passage, split so the words behind each note can be set apart. */
	let passage = $derived.by(() => {
		const text = fields.flavor_excerpt;
		if (!text) return [];
		const words = [...quotes.values()].sort((a, b) => b.length - a.length);
		const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
		return text
			.split(new RegExp(`(${escaped.join('|')})`))
			.filter(Boolean)
			.map((part) => ({ part, isNote: words.includes(part) }));
	});

	const wordsLock = {
		reason: "Members read the supplier's own tasting notes.",
		href: '/subscription',
		action: 'See membership'
	};
</script>

<section class="rounded-lg p-4 @container {surfaceClass}" aria-label={title}>
	<h3 class="text-xs font-semibold text-muted">{title}</h3>
	{#if notes.length === 0}
		<p class="mt-2 text-sm text-muted">The supplier does not describe this coffee's flavor.</p>
	{:else if layout === 'list'}
		<dl class="mt-3 divide-y divide-line">
			{#each groups as { group, label, members } (group.code)}
				<div class="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2.5 first:pt-0 last:pb-0">
					<dt class="flex items-baseline gap-2 text-xs leading-5 text-muted">
						<span class="h-2 w-2 shrink-0 rounded-full {group.family.dot}" aria-hidden="true"
						></span>
						{label}
					</dt>
					<dd class="space-y-2">
						{#each members as note (note.code)}
							<div>
								<p class="text-sm font-semibold text-ink">{note.label}</p>
								{#if quotes.has(note.code)}
									<p class="text-xs text-muted">“{quotes.get(note.code)}”</p>
								{/if}
							</div>
						{/each}
					</dd>
				</div>
			{/each}
		</dl>
		{#if quotes.size === 0}
			<div class="mt-3 border-t border-line pt-3"><LockedNotice lock={wordsLock} compact /></div>
		{/if}
	{:else}
		<dl class="mt-3 space-y-2.5">
			{#each families as { family, members } (family.label)}
				<div class="grid gap-x-3 gap-y-1 @md:grid-cols-[6.5rem_minmax(0,1fr)] @md:items-baseline">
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
		{#if passage.length > 0}
			<figure class="mt-4 border-t border-line pt-4">
				<blockquote class="text-sm leading-relaxed text-muted">
					“{#each passage as { part, isNote }}{#if isNote}<span class="font-semibold text-ink"
								>{part}</span
							>{:else}{part}{/if}{/each}”
				</blockquote>
				<figcaption class="mt-1.5 text-xs text-muted">{supplier}</figcaption>
			</figure>
		{:else}
			<div class="mt-4 border-t border-line pt-3"><LockedNotice lock={wordsLock} /></div>
		{/if}
	{/if}
</section>
