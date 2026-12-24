<script lang="ts">
	/**
	 * A searchable list of checkboxes for vocabularies too long for chips
	 * (countries, suppliers, varieties). Indented options are members of the
	 * family listed above them.
	 */
	export interface ChecklistOption {
		value: string;
		label: string;
		count?: number | null;
		indent?: boolean;
		/** The option this one is listed under. Its heading then opens, and selects, its members. */
		parent?: string;
	}

	interface Props {
		id: string;
		label: string;
		searchPlaceholder: string;
		options: ChecklistOption[];
		selected: string[];
		disabled?: boolean;
		/** Height of the scrolling list. */
		listClass?: string;
		hideLabel?: boolean;
		/** Shown when there are no options at all. */
		emptyText?: string;
		/** Shown when the search matches none of the options. */
		noMatchText?: string;
		onChange: (selected: string[]) => void;
	}

	let {
		id,
		label,
		searchPlaceholder,
		options,
		selected,
		disabled = false,
		listClass = 'max-h-52',
		hideLabel = false,
		emptyText = 'None in these results.',
		noMatchText = 'No matches.',
		onChange
	}: Props = $props();

	let search = $state('');
	let needle = $derived(search.trim().toLowerCase());
	let visibleOptions = $derived(
		needle
			? options.filter((option) => option.label.toLowerCase().includes(needle))
			: options.filter((option) => !option.parent || open.includes(option.parent))
	);
	let open = $state<string[]>([]);
	const membersOf = (value: string) =>
		options.filter((option) => option.parent === value).map((option) => option.value);

	function toggle(value: string, checked: boolean) {
		const members = membersOf(value);
		if (members.length > 0) {
			const others = selected.filter((entry) => !members.includes(entry));
			onChange(checked ? [...others, ...members] : others);
			return;
		}
		onChange(checked ? [...selected, value] : selected.filter((entry) => entry !== value));
	}
</script>

<div class="min-w-0">
	<div class="flex items-baseline justify-between gap-3">
		<label for={id} class={hideLabel ? 'sr-only' : 'text-xs font-semibold text-ink'}>{label}</label>
		{#if selected.length > 0}
			<button
				type="button"
				class="text-xs text-link hover:text-accent"
				{disabled}
				onclick={() => onChange([])}
			>
				Clear {selected.length}
			</button>
		{/if}
	</div>
	<input
		{id}
		type="search"
		bind:value={search}
		{disabled}
		placeholder={searchPlaceholder}
		class="mt-1.5 w-full rounded-md border border-line bg-surface-canvas px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
	/>
	<ul
		class="mt-1.5 {listClass} overflow-y-auto rounded-md border border-line bg-surface-canvas py-1"
		aria-label={label}
	>
		{#each visibleOptions as option (option.value)}
			{@const members = membersOf(option.value)}
			{@const chosen = members.filter((value) => selected.includes(value)).length}
			{@const isSelected =
				members.length > 0 ? chosen === members.length : selected.includes(option.value)}
			{@const isEmpty = option.count === 0 && !isSelected}
			<li class="flex items-center hover:bg-surface-panel">
				<label
					class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-3 py-1 text-sm text-ink {option.indent &&
					!needle
						? 'pl-8'
						: ''} {isEmpty ? 'opacity-40' : ''}"
				>
					<input
						type="checkbox"
						checked={isSelected}
						indeterminate={chosen > 0 && !isSelected}
						disabled={disabled || isEmpty}
						onchange={(event) => toggle(option.value, event.currentTarget.checked)}
						class="h-4 w-4 rounded border border-line text-accent focus:ring-2 focus:ring-accent"
					/>
					<span class="min-w-0 flex-1 truncate">{option.label}</span>
					{#if option.count !== undefined && option.count !== null}
						<span class="text-xs tabular-nums text-muted">{option.count.toLocaleString()}</span>
					{/if}
				</label>
				{#if options.some((entry) => entry.parent)}
					{#if members.length > 0 && !needle}
						{@const isOpen = open.includes(option.value)}
						<button
							type="button"
							class="mr-1 rounded p-1.5 text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
							aria-expanded={isOpen}
							aria-label={`${isOpen ? 'Hide' : 'Show'} ${option.label} notes`}
							onclick={() =>
								(open = isOpen
									? open.filter((value) => value !== option.value)
									: [...open, option.value])}
						>
							<svg
								class="h-3.5 w-3.5 transition-transform {isOpen ? 'rotate-90' : ''}"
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
					{:else}
						<span class="mr-1 w-[1.625rem] shrink-0"></span>
					{/if}
				{/if}
			</li>
		{:else}
			<li class="px-3 py-2 text-sm text-muted">
				{options.length === 0 ? emptyText : noMatchText}
			</li>
		{/each}
	</ul>
</div>
