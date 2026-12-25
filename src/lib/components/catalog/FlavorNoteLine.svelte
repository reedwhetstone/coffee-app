<script lang="ts">
	import { flavorCardLabel, flavorFamily, flavorNotesOf } from '$lib/catalog/flavorNotes';

	/** A coffee's first flavor notes, for a card. A coffee without notes takes no space. */
	let { coffee, limit = 3 }: { coffee: unknown; limit?: number } = $props();

	let notes = $derived(flavorNotesOf(coffee) ?? []);
	let hidden = $derived(notes.slice(limit));
</script>

{#if notes.length > 0}
	<ul
		class="flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-medium text-muted"
		aria-label="Flavor notes"
	>
		{#each notes.slice(0, limit) as note (note.code)}
			<li class="inline-flex items-center gap-1.5">
				<span
					class="h-2 w-2 shrink-0 rounded-full {flavorFamily(note.group).dot}"
					aria-hidden="true"
				></span>
				{flavorCardLabel(note)}
			</li>
		{/each}
		{#if hidden.length > 0}
			<li>+{hidden.length} more</li>
		{/if}
	</ul>
{/if}
