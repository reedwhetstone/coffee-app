<script lang="ts">
	import { untrack } from 'svelte';
	import { filterStore } from '$lib/stores/filterStore';
	import type { CatalogGrowerOptions, CatalogGrowerSuggestion } from '$lib/catalog/filterOptions';
	import {
		growerOptionsRequest,
		growerSelectionLabel,
		growerSuggestionDetail,
		matchGrowerSuggestions,
		selectGrowerSuggestion
	} from '$lib/catalog/growers';
	import {
		GROWER_TEXT_MAX_LENGTH,
		readGrowerSelection,
		type CatalogGrowerSelection
	} from '$lib/catalog/urlState';

	/**
	 * One search over farm, producer, co-op and mill names. Choosing a suggestion
	 * selects that exact name in the country shown; any other text is searched for
	 * within names.
	 */
	interface Props {
		/** The names are a large list, so they are read only while this is true. */
		active: boolean;
	}

	let { active }: Props = $props();

	const uid = $props.id();
	const inputId = `${uid}-input`;
	const listId = `${uid}-list`;
	const MAX_SHOWN = 50;

	let selection = $derived(readGrowerSelection($filterStore.filters.grower));

	// ── Names ─────────────────────────────────────────────────────────────────
	let names = $state.raw<CatalogGrowerOptions | null>(null);
	let status = $state<'loading' | 'ready' | 'unavailable'>('loading');
	let loadedRequest: string | null = null;
	let attempt = $state(0);
	let request = $derived(
		growerOptionsRequest({
			filters: $filterStore.filters,
			sortField: null,
			sortDirection: null,
			showWholesale: $filterStore.showWholesale,
			wholesaleOnly: $filterStore.wholesaleOnly,
			...($filterStore.includeUnstocked ? { includeUnstocked: true } : {})
		})
	);

	async function readNames(url: string, signal: AbortSignal): Promise<CatalogGrowerOptions | null> {
		const response = await fetch(url, { signal });
		if (!response.ok) return null;
		const body = (await response.json()) as { growers?: CatalogGrowerOptions | null };
		return body.growers ?? null;
	}

	$effect(() => {
		const url = request;
		void attempt;
		if (!active || url === loadedRequest) return;
		const controller = new AbortController();
		untrack(() => (status = 'loading'));
		readNames(url, controller.signal)
			.catch(() => null)
			.then((next) => {
				if (controller.signal.aborted) return;
				names = next;
				status = next ? 'ready' : 'unavailable';
				loadedRequest = next ? url : null;
			});
		return () => controller.abort();
	});

	// ── Search box ────────────────────────────────────────────────────────────
	type Option = { kind: 'text'; text: string } | { kind: 'name'; entry: CatalogGrowerSuggestion };

	let inputElement = $state<HTMLInputElement>();
	let listElement = $state<HTMLElement>();
	let query = $state('');
	let open = $state(false);
	let activeIndex = $state(-1);

	let text = $derived(query.trim());
	let matches = $derived(matchGrowerSuggestions(names?.suggestions ?? [], text));
	let options = $derived<Option[]>([
		...(text ? [{ kind: 'text' as const, text }] : []),
		...matches.slice(0, MAX_SHOWN).map((entry) => ({ kind: 'name' as const, entry }))
	]);
	let listNote = $derived(
		names === null
			? 'Loading names'
			: matches.length === 0
				? text
					? 'No name listed here contains that text.'
					: 'None in these results.'
				: matches.length > MAX_SHOWN
					? `Showing ${MAX_SHOWN} of ${matches.length.toLocaleString()} names. Type to narrow the list.`
					: null
	);

	const optionId = (index: number) => `${uid}-option-${index}`;

	function isSelected(option: Option): boolean {
		if (!selection) return false;
		if (option.kind === 'text') return !selection.exact && selection.name === option.text;
		const countries = selection.countries ?? [];
		return (
			selection.exact === true &&
			selection.name === option.entry.name &&
			(option.entry.country === null
				? countries.length === 0
				: countries.includes(option.entry.country))
		);
	}

	function hide() {
		open = false;
		activeIndex = -1;
	}

	function apply(next: CatalogGrowerSelection) {
		filterStore.setFilter('grower', next);
		query = '';
		hide();
	}

	function choose(option: Option) {
		apply(option.kind === 'text' ? { name: option.text } : selectGrowerSuggestion(option.entry));
	}

	function clear() {
		filterStore.setFilter('grower', '');
		// The button that was just used is gone.
		inputElement?.focus();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (options.length === 0) return;
			const step = event.key === 'ArrowDown' ? 1 : -1;
			activeIndex =
				!open || activeIndex === -1
					? step === 1
						? 0
						: options.length - 1
					: (activeIndex + step + options.length) % options.length;
			open = true;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const option = options[activeIndex];
			if (open && option) choose(option);
			else if (text) apply({ name: text });
		} else if (event.key === 'Escape' && open) {
			// Closes the suggestions first, and the panel only when pressed again.
			event.preventDefault();
			event.stopPropagation();
			hide();
		}
	}

	$effect(() => {
		if (!open || activeIndex < 0) return;
		listElement
			?.querySelector<HTMLElement>(`#${CSS.escape(optionId(activeIndex))}`)
			?.scrollIntoView?.({ block: 'nearest' });
	});
</script>

<div class="min-w-0">
	<div class="flex items-baseline justify-between gap-3">
		<label for={inputId} class="text-xs font-semibold text-ink">Farm or producer</label>
		{#if selection}
			<button type="button" class="text-xs text-link hover:text-accent" onclick={clear}>
				Clear<span class="sr-only"> farm or producer</span>
			</button>
		{/if}
	</div>

	{#if selection}
		<p class="mt-1 break-words text-sm text-ink" data-grower-selection>
			{growerSelectionLabel(selection)}
		</p>
	{/if}

	<div class="relative mt-1.5">
		<input
			bind:this={inputElement}
			bind:value={query}
			id={inputId}
			type="text"
			role="combobox"
			autocomplete="off"
			spellcheck="false"
			enterkeyhint="search"
			maxlength={GROWER_TEXT_MAX_LENGTH}
			disabled={status === 'unavailable'}
			placeholder="Search farms, producers, co-ops, mills"
			aria-expanded={open}
			aria-controls={listId}
			aria-autocomplete="list"
			aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
			onfocus={() => (open = true)}
			onclick={() => (open = true)}
			onblur={hide}
			oninput={() => {
				open = true;
				activeIndex = -1;
			}}
			onkeydown={handleKeydown}
			class="w-full rounded-md border border-line bg-surface-canvas px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
		/>
		<div
			class="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-md border border-line bg-surface-canvas shadow-lg {open &&
			status !== 'unavailable'
				? ''
				: 'hidden'}"
		>
			<!-- Keeps focus in the search box while the list is scrolled or clicked. -->
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div
				bind:this={listElement}
				id={listId}
				role="listbox"
				aria-label="Farm or producer"
				class="max-h-60 overflow-y-auto overscroll-contain"
				onmousedown={(event) => event.preventDefault()}
			>
				{#each options as option, index (option.kind === 'text' ? 'text' : JSON.stringify( [option.entry.name, option.entry.country] ))}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						id={optionId(index)}
						role="option"
						tabindex="-1"
						aria-selected={isSelected(option)}
						class="flex cursor-pointer items-baseline gap-3 px-3 py-2 hover:bg-surface-panel {index ===
						activeIndex
							? 'bg-accent/15'
							: ''}"
						onclick={() => choose(option)}
					>
						{#if option.kind === 'text'}
							<span class="min-w-0 flex-1 break-words text-sm text-ink"
								>Any name containing “{option.text}”</span
							>
						{:else}
							<span class="min-w-0 flex-1">
								<span class="block break-words text-sm text-ink">{option.entry.name}</span>
								<span class="block text-xs text-muted">{growerSuggestionDetail(option.entry)}</span>
							</span>
							<span class="text-xs tabular-nums text-muted"
								>{option.entry.count.toLocaleString()}<span class="sr-only">
									{option.entry.count === 1 ? 'coffee' : 'coffees'}</span
								></span
							>
						{/if}
					</div>
				{/each}
			</div>
			{#if listNote}
				<p class="border-t border-line px-3 py-2 text-xs text-muted first:border-t-0">{listNote}</p>
			{/if}
		</div>
	</div>

	<p class="sr-only" role="status">
		{#if open && names}
			{matches.length.toLocaleString()}
			{matches.length === 1 ? 'name' : 'names'} available
		{/if}
	</p>

	{#if status === 'unavailable'}
		<p class="mt-2 text-xs text-muted">
			Farm and producer names are unavailable right now.
			<button
				type="button"
				class="font-semibold text-link hover:text-accent"
				onclick={() => (attempt += 1)}>Try again</button
			>
		</p>
	{:else if names && names.unnamedCoffeeCount > 0}
		<p class="mt-2 text-xs text-muted" data-unnamed-growers>
			{names.unnamedCoffeeCount.toLocaleString()}
			{names.unnamedCoffeeCount === 1 ? 'coffee' : 'coffees'} matching your other filters
			{names.unnamedCoffeeCount === 1 ? 'names' : 'name'} no farm or producer, so
			{names.unnamedCoffeeCount === 1 ? 'it' : 'they'} cannot match a name chosen here.
		</p>
	{/if}
</div>
