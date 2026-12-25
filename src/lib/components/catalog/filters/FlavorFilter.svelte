<script lang="ts">
	import { filterStore } from '$lib/stores/filterStore';
	import { selectedList } from '$lib/catalog/filterOptionsView';
	import {
		flavorNoteOptionLabel,
		searchFlavorGroups,
		toggleFlavorGroup,
		toggleFlavorNote,
		type FlavorSelection
	} from '$lib/catalog/flavorNotes';

	/** Flavor groups that open into their notes. Any selected group or note matches. */
	const id = 'catalog-panel-flavor';

	let groups = $derived($filterStore.flavorGroups);
	let selection = $derived<FlavorSelection>({
		groups: selectedList($filterStore.filters.flavor_group),
		notes: selectedList($filterStore.filters.flavor_note)
	});
	let selectedCount = $derived(selection.groups.length + selection.notes.length);
	let search = $state('');
	let searching = $derived(search.trim() !== '');
	let shown = $derived(searchFlavorGroups(groups ?? [], search));
	let toggled = $state<Record<string, boolean>>({});
	let status = $derived($filterStore.optionsStatus);

	const isOpen = (group: { code: string; notes: { code: string }[] }) =>
		searching ||
		(toggled[group.code] ?? group.notes.some((note) => selection.notes.includes(note.code)));

	function apply(next: FlavorSelection) {
		filterStore.setFilters({ flavor_group: next.groups, flavor_note: next.notes });
	}
</script>

{#snippet option(
	label: string,
	count: number,
	state: { checked: boolean; mixed?: boolean; included?: boolean; indent?: boolean },
	onToggle: (checked: boolean) => void
)}
	{@const empty = count === 0 && !state.checked && !state.mixed}
	<label
		class="flex min-w-0 flex-1 items-center gap-2 px-3 py-1 text-sm text-ink {state.indent
			? 'pl-8'
			: ''} {empty ? 'opacity-40' : state.included ? '' : 'cursor-pointer'}"
	>
		<input
			type="checkbox"
			checked={state.checked}
			indeterminate={state.mixed ?? false}
			disabled={empty || state.included}
			onchange={(event) => onToggle(event.currentTarget.checked)}
			class="h-4 w-4 rounded border border-line text-accent focus:ring-2 focus:ring-accent"
		/>
		<span class="min-w-0 flex-1">{label}</span>
		<span class="text-xs tabular-nums text-muted">{count.toLocaleString()}</span>
	</label>
{/snippet}

<div class="min-w-0 space-y-2">
	<div>
		<div class="flex items-baseline justify-between gap-3">
			<label for={id} class="text-xs font-semibold text-ink">Flavor notes</label>
			{#if selectedCount > 0}
				<button
					type="button"
					class="text-xs text-ink underline underline-offset-2 hover:no-underline"
					onclick={() => apply({ groups: [], notes: [] })}
				>
					Clear {selectedCount}
				</button>
			{/if}
		</div>
		{#if groups === null}
			<p class="mt-1.5 text-sm text-muted">
				{status === 'loading' ? 'Loading options' : 'Flavor notes are unavailable right now.'}
			</p>
		{:else}
			<input
				{id}
				type="search"
				bind:value={search}
				placeholder="Search flavors, such as blueberry"
				class="mt-1.5 w-full rounded-md border border-line bg-surface-canvas px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
			/>
			<ul
				class="mt-1.5 max-h-[28rem] overflow-y-auto rounded-md border border-line bg-surface-canvas py-1"
				aria-label="Flavor notes"
			>
				{#each shown as group (group.code)}
					{@const whole = selection.groups.includes(group.code)}
					{@const open = isOpen(group)}
					{@const full = groups.find((entry) => entry.code === group.code) ?? group}
					<li>
						<div class="flex items-center hover:bg-surface-panel">
							{@render option(
								group.label,
								group.count,
								{
									checked: whole,
									mixed: !whole && full.notes.some((note) => selection.notes.includes(note.code))
								},
								(checked) => apply(toggleFlavorGroup(selection, full, checked))
							)}
							{#if !searching}
								<button
									type="button"
									class="mr-1 rounded p-1.5 text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
									aria-expanded={open}
									aria-label={`${open ? 'Hide' : 'Show'} ${group.label} notes`}
									onclick={() => (toggled[group.code] = !open)}
								>
									<svg
										class="h-3.5 w-3.5 transition-transform {open ? 'rotate-90' : ''}"
										fill="none"
										stroke="currentColor"
										viewBox="0 0 24 24"
										aria-hidden="true"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											d="M9 5l7 7-7 7"
										/>
									</svg>
								</button>
							{/if}
						</div>
						{#if open}
							<ul aria-label={`${group.label} notes`}>
								{#each group.notes as note (note.code)}
									<li class="flex hover:bg-surface-panel {searching ? '' : 'pr-[1.875rem]'}">
										{@render option(
											flavorNoteOptionLabel(note, group),
											note.count,
											{
												checked: whole || selection.notes.includes(note.code),
												included: whole,
												indent: true
											},
											(checked) => apply(toggleFlavorNote(selection, note.code, checked))
										)}
									</li>
								{/each}
							</ul>
						{/if}
					</li>
				{:else}
					<li class="px-3 py-2 text-sm text-muted">
						{searching ? 'No flavor note by that name.' : 'None in these results.'}
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	<p class="text-xs text-muted">
		Shows coffees whose supplier names any flavor you select. A group includes every note under it.
	</p>
</div>
