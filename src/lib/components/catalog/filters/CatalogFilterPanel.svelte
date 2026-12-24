<script lang="ts">
	import { untrack } from 'svelte';
	import { get } from 'svelte/store';
	import { filterStore } from '$lib/stores/filterStore';
	import {
		GRADE_KINDS,
		STOCKED_WINDOWS,
		catalogFilterLock,
		gradeLabel,
		isStatedScoreProtocol,
		readRange,
		scoreProtocolLabel,
		type CatalogFilterAccess
	} from '$lib/catalog/filterModel';
	import {
		arrivalOptionOrder,
		countedOptions,
		familyNotes,
		selectedList,
		selectedOne,
		vocabularyOptions
	} from '$lib/catalog/filterOptionsView';
	import {
		formatProcessDisplayValue,
		isFarmProcessFacetOption,
		isPublicProcessFacetOption
	} from '$lib/catalog/processDisplay';
	import {
		MOISTURE_MAX_LIMIT,
		SCREEN_SIZE_MAX,
		SCREEN_SIZE_MIN,
		isMoistureMax
	} from '$lib/catalog/urlState';
	import { formatSourceName } from '$lib/utils/formatters';
	import { DISCLOSURE_LABELS } from '$lib/styles/chartColors';
	import { FLAVOR_GROUPS, FLAVOR_NOTE_BY_CODE } from '$lib/catalog/flavorNotes';
	import FilterChips from './FilterChips.svelte';
	import SearchableChecklist from './SearchableChecklist.svelte';
	import LockedNotice from './LockedNotice.svelte';
	import RangeFields from './RangeFields.svelte';
	import DecafFilter from './DecafFilter.svelte';
	import GrowerFilter from './GrowerFilter.svelte';

	interface Props {
		access: CatalogFilterAccess;
		resultCount: number;
		activeFilterCount: number;
		onClose: () => void;
	}

	let { access, resultCount, activeFilterCount, onClose }: Props = $props();

	let filters = $derived($filterStore.filters);
	let counts = $derived($filterStore.facetCounts);
	let values = $derived($filterStore.uniqueValues);
	let vocabulary = $derived($filterStore.vocabulary);
	let optionsStatus = $derived($filterStore.optionsStatus);
	// Shown in place of an option list that has nothing to list yet.
	let optionsNote = $derived(
		optionsStatus === 'loading'
			? 'Loading options'
			: optionsStatus === 'unavailable'
				? 'Options are unavailable right now.'
				: 'None in these results.'
	);

	// ── Origin and supplier ───────────────────────────────────────────────────
	let continent = $derived(selectedOne(filters.continent));
	let continentOptions = $derived(
		countedOptions({
			values: values.continents,
			counts: counts.continents,
			selected: continent,
			sort: 'label'
		})
	);
	let countries = $derived(selectedList(filters.country));
	let countryOptions = $derived(
		countedOptions({
			values: values.countries,
			counts: counts.countries,
			selected: countries,
			sort: 'label'
		})
	);
	let suppliers = $derived(selectedList(filters.source));
	let supplierOptions = $derived(
		countedOptions({
			values: values.sources,
			counts: counts.sources,
			selected: suppliers,
			label: formatSourceName,
			sort: 'label'
		})
	);
	let region = $derived(
		Array.isArray(filters.region) ? selectedList(filters.region) : selectedOne(filters.region)
	);
	let regionOptions = $derived(
		countedOptions({
			values: values.regions,
			counts: counts.regions,
			selected: region,
			sort: 'label'
		})
	);
	let supplierScope = $derived(
		$filterStore.wholesaleOnly ? 'wholesale' : $filterStore.showWholesale ? 'all' : 'hobbyist'
	);
	let wholesaleOnlyLock = $derived(catalogFilterLock(access, 'wholesaleOnly'));

	// ── Certification and farm or producer ────────────────────────────────────
	let certificationLock = $derived(catalogFilterLock(access, 'certification'));
	let growerLock = $derived(catalogFilterLock(access, 'grower'));
	let certifications = $derived(selectedList(filters.certification));
	let certificationOptions = $derived(
		countedOptions({
			values: values.certifications,
			counts: counts.certifications,
			selected: certifications
		})
	);
	// Every other option can arrive without the certification counts.
	let certificationNote = $derived(
		optionsStatus === 'ready' && counts.certifications === undefined
			? 'Options are unavailable right now.'
			: optionsNote
	);

	// ── Process ───────────────────────────────────────────────────────────────
	let processLock = $derived(catalogFilterLock(access, 'process'));
	let baseMethod = $derived(selectedOne(filters.processing_base_method));
	let fermentation = $derived(selectedOne(filters.fermentation_type));
	let additive = $derived(selectedOne(filters.process_additive));
	let dryingMethods = $derived(selectedList(filters.drying_method_code));
	function processOptions(key: string, facet: string, selected: string[]) {
		return countedOptions({
			values: values[key === 'process_additive' ? 'process_additives' : key],
			counts: counts[facet],
			selected,
			label: formatProcessDisplayValue,
			keep: key === 'processing_base_method' ? isFarmProcessFacetOption : isPublicProcessFacetOption
		});
	}
	let additiveState = $derived(
		filters.has_additives === true ? ['yes'] : filters.has_additives === false ? ['no'] : []
	);
	let dryingOptions = $derived(
		vocabularyOptions({
			entries: vocabulary?.drying_methods,
			counts: counts.drying_methods,
			selected: dryingMethods
		})
	);
	let dryingNotes = $derived(familyNotes(vocabulary?.drying_methods));

	// ── Flavor ────────────────────────────────────────────────────────────────
	// MOCKUP: the selection stays in this panel, and the counts are the list's own.
	let flavorLock = $derived(catalogFilterLock(access, 'flavor'));
	let flavors = $state<string[]>([]);
	const flavorOptions = FLAVOR_GROUPS.flatMap((group) => [
		{ value: `group:${group.code}`, label: group.label, count: group.count },
		...group.notes.map((note) => ({
			value: note.code,
			label: note.label === group.label ? `${note.label} (general)` : note.label,
			count: note.count,
			indent: true,
			parent: `group:${group.code}`
		}))
	]);
	let shownCount = $derived(
		flavors.length > 0
			? flavors.reduce((sum, code) => sum + (FLAVOR_NOTE_BY_CODE.get(code)?.count ?? 0), 0)
			: resultCount
	);

	// ── Variety ───────────────────────────────────────────────────────────────
	let varietyLock = $derived(catalogFilterLock(access, 'variety'));
	let varieties = $derived(selectedList(filters.variety_code));
	let varietyOptions = $derived(
		vocabularyOptions({
			entries: vocabulary?.varieties,
			counts: counts.varieties,
			selected: varieties
		})
	);
	let species = $derived(selectedList(filters.species_code));
	let speciesOptions = $derived(
		vocabularyOptions({
			entries: vocabulary?.species,
			counts: counts.species_codes,
			selected: species
		})
	);
	let unstandardized = $derived($filterStore.unstandardizedVarietyCount);

	// ── Freshness ─────────────────────────────────────────────────────────────
	let freshnessLock = $derived(catalogFilterLock(access, 'freshness'));
	let stockedDays = $derived(filters.stocked_days ? [String(filters.stocked_days)] : []);
	let arrivalOptions = $derived(
		arrivalOptionOrder(
			countedOptions({
				values: values.arrivalDates,
				counts: counts.arrivalDates,
				selected: selectedOne(filters.arrival_date),
				sort: 'given'
			})
		)
	);

	// ── Grade and quality ─────────────────────────────────────────────────────
	let gradingLock = $derived(catalogFilterLock(access, 'grading'));
	let scoreLock = $derived(catalogFilterLock(access, 'score'));
	let grades = $derived($filterStore.grades);
	let gradeCodes = $derived(selectedList(filters.grade_code));
	// One selection spans every kind of grade, so each group shows its own
	// designations and writes the whole selection back.
	let gradeGroups = $derived(
		GRADE_KINDS.map((kind) => {
			const ofKind = (code: string) => {
				const known = grades?.find((grade) => grade.code === code);
				return known
					? known.dimensions.includes(kind.dimension)
					: (counts[kind.facet] ?? []).some((entry) => entry.value === code);
			};
			return {
				...kind,
				options: countedOptions({
					values: values[kind.facet],
					counts: counts[kind.facet],
					selected: gradeCodes.filter(ofKind),
					label: (code) => gradeLabel(grades, code)
				}).map((option) => ({
					...option,
					title: grades?.find((grade) => grade.code === option.value)?.description
				}))
			};
		}).filter((group) => group.options.length > 0)
	);
	let lotFacts = $derived([
		...(filters.peaberry === true ? ['peaberry'] : []),
		...(filters.lab_analyzed === true ? ['lab_analyzed'] : [])
	]);
	let screen = $derived(readRange(filters.screen_size));
	let screenSizes = $derived(
		[...(counts.screen_size_min ?? [])].sort((a, b) => Number(a.value) - Number(b.value))
	);
	let elevation = $derived(readRange(filters.elevation_masl));
	// Parchment counts stated elevations in 200 m bands, named "1200-1399".
	let elevationBands = $derived(
		[...(counts.elevation_band ?? [])]
			.map((entry) => {
				const [low, high] = entry.value.split('-').map(Number);
				return { low, high, count: entry.count, value: entry.value };
			})
			.filter((band) => Number.isFinite(band.low) && Number.isFinite(band.high))
			.sort((a, b) => a.low - b.low)
	);
	let elevationBand = $derived(
		elevationBands.find(
			(band) =>
				String(elevation.min) === String(band.low) && String(elevation.max) === String(band.high)
		)?.value
	);
	let score = $derived(readRange(filters.score_value));
	let scoreProtocol = $derived(
		typeof filters.score_protocol === 'string' ? filters.score_protocol : ''
	);
	// Absent while the counts are being read, and when they could not be read:
	// only counts that arrived can say that no coffee states a protocol.
	let scoreProtocolCounts = $derived(counts.score_protocols);
	let scoreProtocols = $derived(scoreProtocolCounts ?? []);
	// A choice is only worth offering when some coffee states its protocol.
	let offerScoreProtocol = $derived(
		scoreProtocol !== '' || scoreProtocols.some((entry) => isStatedScoreProtocol(entry.value))
	);

	// A moisture limit the catalog would not apply, held with the applied limit
	// it was typed against, so the error goes when that limit changes.
	let moistureApplied = $derived(String(filters.moisture_max ?? ''));
	let moistureRejected = $state.raw<{ applied: string } | null>(null);
	let moistureError = $derived(moistureRejected?.applied === moistureApplied);

	function setMoistureMax(typed: string) {
		const next = Number(typed);
		if (typed !== '' && !isMoistureMax(next)) {
			moistureRejected = { applied: moistureApplied };
			return;
		}
		moistureRejected = null;
		filterStore.setFilter('moisture_max', typed === '' ? '' : next);
	}

	// ── Transparency ──────────────────────────────────────────────────────────
	let transparencyLock = $derived(catalogFilterLock(access, 'transparency'));
	let disclosure = $derived(selectedOne(filters.processing_disclosure_level));
	// Most disclosed first, however many coffees each has.
	const DISCLOSURE_ORDER = ['high_detail', 'structured', 'narrative', 'label_only', 'none'];
	let disclosureOptions = $derived(
		countedOptions({
			values: values.processing_disclosure_level,
			counts: counts.processing_disclosure_level,
			selected: disclosure,
			label: (level) => DISCLOSURE_LABELS[level] ?? formatProcessDisplayValue(level),
			sort: 'given'
		}).sort((a, b) => {
			const rank = (level: string) => {
				const index = DISCLOSURE_ORDER.indexOf(level);
				return index === -1 ? DISCLOSURE_ORDER.length : index;
			};
			return rank(a.value) - rank(b.value);
		})
	);

	let sections = $state(
		untrack(() => {
			const active = get(filterStore).filters;
			const has = (...keys: string[]) =>
				keys.some((key) => {
					const value = active[key];
					return Array.isArray(value)
						? value.length > 0
						: value !== undefined && value !== null && value !== '';
				});
			return {
				origin: true,
				flavor: false,
				process: catalogFilterLock(access, 'process') === null,
				certification: has('certification'),
				grower: has('grower'),
				decaf: has('decaf'),
				variety: has('variety_code', 'species_code', 'cultivar_detail'),
				freshness: has('stocked_days', 'arrival_date'),
				transparency: has('processing_disclosure_level'),
				grading: has(
					'grade_code',
					'peaberry',
					'lab_analyzed',
					'screen_size',
					'moisture_max',
					'elevation_masl',
					'score_value',
					'score_protocol'
				)
			};
		})
	);

	const sectionClass = 'border-b border-line px-5 py-4';
	const summaryClass =
		'flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink';
</script>

<div class="flex h-full flex-col" data-catalog-filter-panel>
	<header class="flex items-center justify-between border-b border-line px-5 py-4">
		<div class="flex min-w-0 items-baseline gap-3">
			<h2 class="text-lg font-semibold text-ink" id="catalog-filters-title">Filters</h2>
			<p class="text-xs text-muted" aria-live="polite">
				{optionsStatus === 'loading' && Object.keys(counts).length > 0 ? 'Updating counts' : ''}
			</p>
		</div>
		<button
			type="button"
			onclick={onClose}
			class="rounded-md p-2 text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
			aria-label="Close filters"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				class="h-5 w-5"
				viewBox="0 0 20 20"
				fill="currentColor"
			>
				<path
					d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"
				/>
			</svg>
		</button>
	</header>

	<div class="min-h-0 flex-1 overflow-y-auto">
		<details bind:open={sections.origin} class={sectionClass}>
			<summary class={summaryClass}>Origin and supplier</summary>
			<div class="mt-4 space-y-5">
				<FilterChips
					legend="Continent"
					options={continentOptions}
					emptyText={optionsNote}
					selected={continent}
					onChange={(next) => filterStore.setFilter('continent', next[0] ?? '')}
				/>
				<SearchableChecklist
					id="catalog-panel-country"
					label="Country"
					searchPlaceholder="Search countries"
					options={countryOptions}
					emptyText={optionsNote}
					selected={countries}
					onChange={(next) => filterStore.setFilter('country', next)}
				/>
				<SearchableChecklist
					id="catalog-panel-region"
					label="Region"
					searchPlaceholder="Search regions"
					options={regionOptions}
					emptyText={optionsNote}
					selected={region}
					onChange={(next) => filterStore.setFilter('region', next)}
				/>
				<SearchableChecklist
					id="catalog-panel-supplier"
					label="Supplier"
					searchPlaceholder="Search suppliers"
					options={supplierOptions}
					emptyText={optionsNote}
					selected={suppliers}
					onChange={(next) => filterStore.setFilter('source', next)}
				/>
				<fieldset>
					<legend class="mb-2 text-xs font-semibold text-ink">Supplier type</legend>
					<div class="space-y-1.5 text-sm text-ink">
						{#each [{ value: 'all', label: 'All suppliers' }, { value: 'hobbyist', label: 'Hobbyist suppliers only' }, { value: 'wholesale', label: 'Wholesale suppliers only' }] as option (option.value)}
							{@const locked = option.value === 'wholesale' && wholesaleOnlyLock !== null}
							<label class="flex items-center gap-2 {locked ? 'opacity-50' : ''}">
								<input
									type="radio"
									name="catalog-supplier-scope"
									value={option.value}
									checked={supplierScope === option.value}
									disabled={locked}
									onchange={() =>
										filterStore.setSupplierScope(option.value as 'all' | 'hobbyist' | 'wholesale')}
									class="h-4 w-4 border border-line text-accent focus:ring-2 focus:ring-accent"
								/>
								<span>{option.label}</span>
							</label>
						{/each}
					</div>
					{#if wholesaleOnlyLock}
						<div class="mt-2"><LockedNotice lock={wholesaleOnlyLock} compact /></div>
					{/if}
				</fieldset>
			</div>
		</details>

		<details bind:open={sections.flavor} class={sectionClass} data-catalog-flavor>
			<summary class={summaryClass}>Flavor</summary>
			<div class="mt-4 space-y-2">
				{#if flavorLock}
					<LockedNotice lock={flavorLock} />
				{:else}
					<SearchableChecklist
						id="catalog-panel-flavor"
						label="Flavor notes"
						searchPlaceholder="Search flavors, such as blueberry"
						options={flavorOptions}
						selected={flavors}
						listClass="max-h-[28rem]"
						noMatchText="No flavor note by that name."
						onChange={(next) => (flavors = next)}
					/>
					<p class="text-xs text-muted">
						Shows coffees whose supplier names any flavor you select.
					</p>
				{/if}
			</div>
		</details>

		<details bind:open={sections.grower} class={sectionClass} data-catalog-grower>
			<summary class={summaryClass}>Farm or producer</summary>
			<div class="mt-4">
				{#if growerLock}
					<LockedNotice lock={growerLock} />
				{:else}
					<GrowerFilter active={sections.grower} />
				{/if}
			</div>
		</details>

		<details bind:open={sections.certification} class={sectionClass} data-catalog-certification>
			<summary class={summaryClass}>Certification</summary>
			<div class="mt-4 space-y-2">
				{#if certificationLock}
					<LockedNotice lock={certificationLock} />
				{:else}
					<SearchableChecklist
						id="catalog-panel-certification"
						label="Certification"
						searchPlaceholder="Search certifications"
						options={certificationOptions}
						emptyText={certificationNote}
						selected={certifications}
						onChange={(next) => filterStore.setFilter('certification', next)}
					/>
					<p class="text-xs text-muted">
						Shows coffees with any certification you select. When a supplier lists none, the coffee
						may still be certified.
					</p>
				{/if}
			</div>
		</details>

		<details bind:open={sections.decaf} class={sectionClass} data-catalog-decaf>
			<summary class={summaryClass}>Decaf</summary>
			<div class="mt-4">
				<DecafFilter {access} />
			</div>
		</details>

		<details bind:open={sections.process} class={sectionClass}>
			<summary class={summaryClass}>Process</summary>
			<div class="mt-4 space-y-5">
				{#if processLock}
					<LockedNotice lock={processLock} />
				{:else}
					<FilterChips
						legend="Method"
						options={processOptions('processing_base_method', 'processing_base_method', baseMethod)}
						emptyText={optionsNote}
						selected={baseMethod}
						onChange={(next) => filterStore.setFilter('processing_base_method', next[0] ?? '')}
					/>
					<FilterChips
						legend="Fermentation"
						options={processOptions('fermentation_type', 'fermentation_type', fermentation)}
						emptyText={optionsNote}
						selected={fermentation}
						onChange={(next) => filterStore.setFilter('fermentation_type', next[0] ?? '')}
					/>
					<FilterChips
						legend="Additive"
						options={processOptions('process_additive', 'process_additives', additive)}
						emptyText={optionsNote}
						selected={additive}
						onChange={(next) => filterStore.setFilter('process_additive', next[0] ?? '')}
					/>
					<FilterChips
						legend="Additives disclosed"
						options={[
							{ value: 'yes', label: 'Has additives' },
							{ value: 'no', label: 'No additives' }
						]}
						selected={additiveState}
						onChange={(next) =>
							filterStore.setFilter('has_additives', next.length === 0 ? '' : next[0] === 'yes')}
					/>
					<div>
						<FilterChips
							legend="Drying"
							multiple
							options={dryingOptions}
							emptyText={optionsNote}
							selected={dryingMethods}
							onChange={(next) => filterStore.setFilter('drying_method_code', next)}
						/>
						{#each dryingNotes as note (note)}
							<p class="mt-2 text-xs text-muted">{note}</p>
						{/each}
					</div>
				{/if}
			</div>
		</details>

		<details bind:open={sections.grading} class={sectionClass} data-catalog-grading>
			<summary class={summaryClass}>Grade and quality</summary>
			<div class="mt-4 space-y-5">
				{#if gradingLock}
					<LockedNotice lock={gradingLock} />
				{:else}
					<div class="space-y-4">
						{#each gradeGroups as group (group.dimension)}
							<FilterChips
								legend={`${group.label} grade`}
								multiple
								options={group.options}
								selected={gradeCodes}
								onChange={(next) => filterStore.setFilter('grade_code', next)}
							/>
						{:else}
							<p class="text-sm text-muted">
								<span class="block text-xs font-semibold text-ink">Grade</span>
								{optionsNote}
							</p>
						{/each}
						{#if gradeGroups.length > 0}
							<p class="text-xs text-muted">
								Matches coffees carrying any grade you select, across all groups.
							</p>
						{/if}
					</div>
					<FilterChips
						legend="Lot facts"
						multiple
						options={[
							{ value: 'peaberry', label: 'Peaberry' },
							{ value: 'lab_analyzed', label: 'Lab analyzed' }
						]}
						selected={lotFacts}
						onChange={(next) =>
							filterStore.setFilters({
								peaberry: next.includes('peaberry') ? true : '',
								lab_analyzed: next.includes('lab_analyzed') ? true : ''
							})}
					/>
					<div>
						<RangeFields
							legend="Screen size (64ths of an inch)"
							idPrefix="catalog-panel-screen"
							unit="screen size"
							step={1}
							lowest={SCREEN_SIZE_MIN}
							highest={SCREEN_SIZE_MAX}
							min={screen.min}
							max={screen.max}
							includeUnknown={screen.includeUnknown === true}
							includeUnknownLabel="Include coffees with no stated screen size"
							outOfRangeText={`Screen size is a whole number from ${SCREEN_SIZE_MIN} to ${SCREEN_SIZE_MAX}.`}
							onChange={(range) =>
								filterStore.setFilter('screen_size', {
									min: range.min,
									max: range.max,
									...(range.includeUnknown ? { includeUnknown: true } : {})
								})}
						/>
						{#if screenSizes.length > 0}
							<p class="mt-2 text-xs text-muted" data-screen-sizes>
								Stated smallest screen:
								{screenSizes
									.map((entry) => `${entry.value} (${entry.count.toLocaleString()})`)
									.join(', ')}
							</p>
						{/if}
					</div>
					<div>
						<label for="catalog-panel-moisture" class="text-xs font-semibold text-ink"
							>Moisture at most (%)</label
						>
						<input
							id="catalog-panel-moisture"
							type="number"
							inputmode="decimal"
							min="0"
							max={MOISTURE_MAX_LIMIT}
							step="0.1"
							placeholder="For example 11"
							value={filters.moisture_max ?? ''}
							onchange={(event) => setMoistureMax(event.currentTarget.value)}
							class="mt-1.5 w-full rounded-md border border-line bg-surface-canvas px-2 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
						/>
						{#if moistureError}
							<p class="mt-1.5 text-xs text-danger" role="alert">
								Moisture is a percentage above 0, up to {MOISTURE_MAX_LIMIT}.
							</p>
						{/if}
						<p class="mt-2 text-xs text-muted">
							Only coffees with a stated moisture reading match.
						</p>
					</div>
					<div>
						<RangeFields
							legend="Growing elevation (meters above sea level)"
							idPrefix="catalog-panel-elevation"
							unit="elevation"
							step={50}
							min={elevation.min}
							max={elevation.max}
							includeUnknown={elevation.includeUnknown === true}
							includeUnknownLabel="Include coffees with no stated elevation"
							onChange={(range) =>
								filterStore.setFilter('elevation_masl', {
									min: range.min,
									max: range.max,
									...(range.includeUnknown ? { includeUnknown: true } : {})
								})}
						/>
						{#if elevationBands.length > 0}
							<div class="mt-3">
								<FilterChips
									legend="Elevation band"
									hideLegend
									options={elevationBands.map((band) => ({
										value: band.value,
										label: `${band.low.toLocaleString()} to ${band.high.toLocaleString()} m`,
										count: band.count
									}))}
									selected={elevationBand ? [elevationBand] : []}
									onChange={(next) => {
										const band = elevationBands.find((entry) => entry.value === next[0]);
										filterStore.setFilter(
											'elevation_masl',
											band
												? {
														min: String(band.low),
														max: String(band.high),
														...(elevation.includeUnknown ? { includeUnknown: true } : {})
													}
												: ''
										);
									}}
								/>
							</div>
						{/if}
						<p class="mt-2 text-xs text-muted">
							Matches coffees whose stated elevation range overlaps yours.
						</p>
					</div>
					<div>
						<RangeFields
							legend="Cup score"
							idPrefix="catalog-panel-score"
							unit="score"
							step={0.5}
							highest={100}
							min={score.min}
							max={score.max}
							disabled={scoreLock !== null}
							onChange={(range) =>
								filterStore.setFilter('score_value', { min: range.min, max: range.max })}
						/>
						{#if scoreLock}
							<div class="mt-2"><LockedNotice lock={scoreLock} compact /></div>
						{:else if offerScoreProtocol}
							<label
								for="catalog-panel-score-protocol"
								class="mt-3 block text-xs font-semibold text-ink">Scoring protocol</label
							>
							<select
								id="catalog-panel-score-protocol"
								value={scoreProtocol}
								onchange={(event) =>
									filterStore.setFilter('score_protocol', event.currentTarget.value)}
								class="mt-1.5 w-full rounded-md border border-line bg-surface-canvas px-2 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
							>
								<option value="">Any protocol</option>
								{#each scoreProtocols as entry (entry.value)}
									<option value={entry.value}
										>{scoreProtocolLabel(entry.value)} ({entry.count.toLocaleString()})</option
									>
								{/each}
								{#if scoreProtocol !== '' && !scoreProtocols.some((entry) => entry.value === scoreProtocol)}
									<option value={scoreProtocol}>{scoreProtocolLabel(scoreProtocol)}</option>
								{/if}
							</select>
							<p class="mt-2 text-xs text-muted">
								{isStatedScoreProtocol(scoreProtocol)
									? 'These scores share one scale, so you can also sort by cup score.'
									: 'Scores are only ranked against each other within one stated protocol.'}
							</p>
						{:else if scoreProtocolCounts === undefined}
							<p class="mt-2 text-xs text-muted" data-score-protocol-unknown>
								{optionsStatus === 'loading'
									? 'Loading scoring protocols'
									: 'Scoring protocols are unavailable right now.'}
							</p>
						{:else}
							<p class="mt-2 text-xs text-muted" data-score-protocol-note>
								No supplier in these results says which protocol its score follows, so scores are
								each supplier's own and are not ranked against each other.
							</p>
						{/if}
					</div>
				{/if}
			</div>
		</details>

		<details bind:open={sections.variety} class={sectionClass}>
			<summary class={summaryClass}>Variety</summary>
			<div class="mt-4 space-y-5">
				{#if varietyLock}
					<div>
						<label for="catalog-panel-variety-text" class="text-xs font-semibold text-ink"
							>Variety name</label
						>
						<input
							id="catalog-panel-variety-text"
							type="search"
							value={filters.cultivar_detail ?? ''}
							onchange={(event) =>
								filterStore.setFilter('cultivar_detail', event.currentTarget.value.trim())}
							placeholder="Type a variety, such as Gesha"
							class="mt-1.5 w-full rounded-md border border-line bg-surface-canvas px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
						/>
						<p class="mt-2 text-xs text-muted">Matches the variety as each supplier wrote it.</p>
					</div>
					<LockedNotice lock={varietyLock} />
				{:else}
					<SearchableChecklist
						id="catalog-panel-variety"
						label="Variety"
						searchPlaceholder="Search varieties, such as Gesha"
						options={varietyOptions}
						emptyText={optionsNote}
						selected={varieties}
						noMatchText="No variety by that name yet."
						onChange={(next) => filterStore.setFilter('variety_code', next)}
					/>
					<p class="text-xs text-muted">
						Choosing a family, such as Bourbon, includes the varieties listed under it.
					</p>
					{#if unstandardized !== null && unstandardized > 0}
						<p class="text-xs text-muted" data-unstandardized-variety>
							{unstandardized.toLocaleString()}
							{unstandardized === 1 ? 'coffee' : 'coffees'} matching your other filters
							{unstandardized === 1 ? 'has' : 'have'} no standardized variety, so
							{unstandardized === 1 ? 'it' : 'they'} cannot match a variety chosen here.
						</p>
					{/if}
					<FilterChips
						legend="Species"
						multiple
						options={speciesOptions}
						emptyText={optionsNote}
						selected={species}
						onChange={(next) => filterStore.setFilter('species_code', next)}
					/>
				{/if}
			</div>
		</details>

		<details bind:open={sections.freshness} class={sectionClass}>
			<summary class={summaryClass}>Freshness</summary>
			<div class="mt-4 space-y-5">
				<div>
					<FilterChips
						legend="Stocked by Purveyors in the"
						options={STOCKED_WINDOWS.map((window) => ({
							value: String(window.days),
							label: window.label
						}))}
						selected={stockedDays}
						disabled={freshnessLock !== null}
						onChange={(next) => filterStore.setFilter('stocked_days', next[0] ?? '')}
					/>
					{#if freshnessLock}
						<div class="mt-2"><LockedNotice lock={freshnessLock} compact /></div>
					{:else}
						<p class="mt-2 text-xs text-muted">
							Counts from the day a coffee first appeared in this catalog, not the supplier's
							arrival date.
						</p>
					{/if}
				</div>
				<div>
					<label for="catalog-panel-arrival" class="text-xs font-semibold text-ink"
						>Supplier arrival</label
					>
					<select
						id="catalog-panel-arrival"
						value={filters.arrival_date ?? ''}
						onchange={(event) => filterStore.setFilter('arrival_date', event.currentTarget.value)}
						class="mt-1.5 w-full rounded-md border border-line bg-surface-canvas px-2 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
					>
						<option value="">Any arrival</option>
						{#each arrivalOptions as option (option.value)}
							<option value={option.value}
								>{option.label}{option.count !== null && option.count !== undefined
									? ` (${option.count.toLocaleString()})`
									: ''}</option
							>
						{/each}
					</select>
				</div>
			</div>
		</details>

		<details bind:open={sections.transparency} class={sectionClass} data-catalog-transparency>
			<summary class={summaryClass}>Transparency</summary>
			<div class="mt-4 space-y-5">
				{#if transparencyLock}
					<LockedNotice lock={transparencyLock} />
				{:else}
					<div>
						<FilterChips
							legend="Process disclosure"
							options={disclosureOptions}
							selected={disclosure}
							emptyText={optionsNote}
							onChange={(next) =>
								filterStore.setFilter('processing_disclosure_level', next[0] ?? '')}
						/>
						<p class="mt-2 text-xs text-muted">
							How much the supplier says about how the coffee was processed.
						</p>
					</div>
				{/if}
			</div>
		</details>
	</div>

	<footer
		class="flex items-center justify-between gap-3 border-t border-line px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
	>
		<button
			type="button"
			onclick={() => filterStore.clearFilters()}
			disabled={activeFilterCount === 0 && flavors.length === 0}
			class="text-sm text-link hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
		>
			Clear all
		</button>
		<button
			type="button"
			onclick={onClose}
			class="rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent/85 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
		>
			Show {shownCount.toLocaleString()}
			{shownCount === 1 ? 'coffee' : 'coffees'}
		</button>
	</footer>
</div>
