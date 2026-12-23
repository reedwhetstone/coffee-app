<script lang="ts">
	import { viewedOffer } from '$lib/analytics/costJourney';
	import LotEconomics from '$lib/components/economics/LotEconomics.svelte';
	import { untrack, type Component, type Snippet } from 'svelte';
	import { detailDialog } from '$lib/utils/panelKeyboard';
	import { dismissOnOutsidePointer } from '$lib/utils/dismissOnOutsidePointer';
	import { coffeeDetailFocus } from '$lib/stores/coffeeDetailFocus.svelte';
	import { page } from '$app/state';
	import { canViewPriceHistoryFor, type PriceHistoryAuth } from '$lib/catalog/priceHistoryAccess';
	import ChartSkeleton from '$lib/components/ChartSkeleton.svelte';
	import SimilarCoffeePanel from '$lib/components/catalog/SimilarCoffeePanel.svelte';
	import {
		formatPricePerLb,
		getBulkSavings,
		getDisplayPrice,
		parsePriceTiers
	} from '$lib/utils/pricing';
	import type { TastingNotes } from '$lib/types/coffee.types';
	import type { CoffeeCatalog } from '$lib/types/component.types';
	import {
		formatProcessDisplayValue,
		normalizeProcessDisplayValue
	} from '$lib/catalog/processDisplay';
	import {
		createCatalogProofSummary,
		getCatalogProofBadges,
		type CatalogProofInput,
		type CatalogProofSummary
	} from '$lib/catalog/proofSummary';
	import { getPurveyorScoreSummary } from '$lib/catalog/purveyorScore';
	import { dryingDisplay, varietyDisplay } from '$lib/catalog/taxonomyDisplay';
	import type { LotPriceContext, LotPriceTier } from '$lib/catalog/priceContext';
	import { getDecafPresentation } from '$lib/catalog/decafPresentation';
	import { formatSourceName } from '$lib/utils/formatters';
	import PriceHistorySparkline from '$lib/components/catalog/PriceHistorySparkline.svelte';
	import DecafBadge from '$lib/components/catalog/DecafBadge.svelte';

	let {
		coffee: initialCoffee,
		parseTastingNotes,
		compact = false,
		highlighted = false,
		annotation = '',
		showSimilarComparisonAction = false,
		canUseBeanMatching = false,
		canViewPriceHistory = undefined,
		enableDetails = true,
		priceContext = null,
		tracked = false,
		onToggleTrack = undefined,
		compareSelected = false,
		onToggleCompare = undefined,
		showCatalogLink = false,
		addToPortfolioHref = undefined,
		initialDetailsOpen = false,
		open = undefined,
		cardAction = undefined,
		detailOnly = false,
		detailCloseLabel = 'Close',
		detailNotice = '',
		onDetailClose = undefined,
		onDetailOpen = undefined,
		detailContent,
		loadDetails
	} = $props<{
		coffee: CoffeeCatalog;
		parseTastingNotes: (tastingNotesJson: string | null | object) => TastingNotes | null;
		compact?: boolean;
		highlighted?: boolean;
		annotation?: string;
		showSimilarComparisonAction?: boolean;
		canUseBeanMatching?: boolean;
		/**
		 * Overrides the price-history entitlement. When omitted, the card uses the
		 * signed-in account: members and Parchment Intelligence see the chart, and
		 * everyone else sees a member teaser.
		 */
		canViewPriceHistory?: boolean;
		similarComparisonActive?: boolean;
		onCompareSimilar?: (coffee: CoffeeCatalog) => void;
		/** Shows an "Add to compare" toggle when provided. */
		onToggleCompare?: (coffee: CoffeeCatalog) => void;
		compareSelected?: boolean;
		enableDetails?: boolean;
		priceContext?: LotPriceContext | null;
		tracked?: boolean;
		onToggleTrack?: (id: number) => void;
		/** Show a "View in catalog" link in the detail panel (for surfaces outside /catalog, e.g. chat canvas). */
		showCatalogLink?: boolean;
		/** Shows an "Add to portfolio" action in the detail panel that opens the add form with this coffee. */
		addToPortfolioHref?: string;
		/** Open the detail panel on mount (used by /catalog?coffee=<id> deep links). */
		initialDetailsOpen?: boolean;
		/**
		 * When given, the embedding surface owns whether the panel is open, for example from
		 * the URL. The card still reports opening and closing through onDetailOpen and
		 * onDetailClose.
		 */
		open?: boolean;
		/** One labeled link in the card's action row, such as "Roast" on a portfolio coffee. */
		cardAction?: { label: string; href: string; ariaLabel?: string };
		/** Reuse only the canonical sheet for a separately owned reference trigger. */
		detailOnly?: boolean;
		/** Optional context-specific label for leaving the detail panel. */
		detailCloseLabel?: string;
		/** Context about the observation shown in this detail sheet. */
		detailNotice?: string;
		/** Optional context owner notified after the detail panel closes. */
		onDetailClose?: () => void;
		/** Notify an embedding surface before opening this exact coffee snapshot. */
		onDetailOpen?: () => void;
		/** Optional page-specific body rendered inside the canonical detail pop-out shell. */
		detailContent?: Snippet;
		loadDetails?: (signal: AbortSignal) => Promise<CoffeeCatalog>;
	}>();

	function priceContextColorClass(tier: LotPriceTier): string {
		switch (tier) {
			case 'well_below':
				return 'text-success-strong';
			case 'below':
				return 'text-success';
			case 'at':
				return 'text-muted';
			case 'above':
				return 'text-warning-strong';
			case 'well_above':
				return 'text-danger';
		}
	}

	type ProcessSummary = {
		base_method?: string | null;
		fermentation_type?: string | null;
		additives?: string[] | null;
		additive_detail?: string | null;
		fermentation_duration_hours?: number | null;
		drying_method?: string | null;
		notes?: string | null;
		disclosure_level?: string | null;
		confidence?: number | null;
		evidence_available?: boolean | null;
	};

	type CoffeeWithStructuredProcess = CoffeeCatalog & {
		process?: ProcessSummary | null;
		proof?: CatalogProofSummary | null;
	};

	type ProcessAnalysis = {
		headline: string;
		details: string[];
		confidenceLabel: string | null;
		disclosureLabel: string | null;
		evidenceLabel: string | null;
	};

	type DetailTab = 'overview' | 'taste-process' | 'pricing' | 'matches';

	const detailTabs: Array<{ id: DetailTab; label: string }> = [
		{ id: 'overview', label: 'Overview' },
		{ id: 'taste-process', label: 'Taste & Process' },
		{ id: 'pricing', label: 'Pricing' },
		{ id: 'matches', label: 'Matches' }
	];

	// Secondary actions on a coffee the viewer may keep: quieter than buying from the supplier.
	const detailActionClass =
		'inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

	let TastingNotesRadar = $state<Component | null>(null);
	let radarComponentLoading = $state(true);
	// Deliberate initial-value capture: the prop seeds the open state only.
	// svelte-ignore state_referenced_locally
	let detailsOpen = $state(initialDetailsOpen || open === true);

	// One shared entitlement rule for every surface that renders a CoffeeCard
	// (catalog, Market Index, portfolio, chat), unless a caller overrides it.
	let showPriceHistory = $derived.by(() => {
		if (canViewPriceHistory !== undefined) return canViewPriceHistory;
		return canViewPriceHistoryFor(page.data?.auth as PriceHistoryAuth | undefined);
	});

	// Opening this card's panel closes any other open coffee panel.
	const detailOwner = Symbol('coffee-detail');
	$effect(() => {
		if (detailsOpen && coffeeDetailFocus.owner === null) coffeeDetailFocus.claim(detailOwner);
	});
	$effect(() => {
		const current = coffeeDetailFocus.owner;
		if (detailsOpen && current !== null && current !== detailOwner) closeDetails();
	});
	$effect(() => () => coffeeDetailFocus.release(detailOwner));
	let activeTab = $state<DetailTab>('overview');

	// An embedding surface that owns the open state (Back, Forward, or a link changed it)
	// is followed without reporting the change back to it.
	$effect(() => {
		if (open === undefined) return;
		const wanted = open;
		untrack(() => {
			if (wanted === detailsOpen) return;
			activeTab = 'overview';
			detailsOpen = wanted;
			if (wanted) coffeeDetailFocus.claim(detailOwner);
			else coffeeDetailFocus.release(detailOwner);
		});
	});
	let hydratedCoffee = $state.raw<CoffeeCatalog | null>(null);
	let hydratedSource = $state.raw<CoffeeCatalog | null>(null);
	let detailsLoading = $state(false);
	let detailsError = $state(false);
	let detailsRetry = $state(0);
	// Resting on a card, or focusing it, starts loading its full detail so the
	// panel has it by the time it opens. The card itself keeps showing the
	// listing row until the panel has been opened.
	let detailsPrefetch = $state(false);
	let detailsShown = $state(false);
	let detailsWanted = $derived(detailsOpen || detailsPrefetch);
	let coffee = $derived(
		(detailsShown || detailsOpen) && hydratedSource === initialCoffee && hydratedCoffee
			? hydratedCoffee
			: initialCoffee
	);
	let panel = $state<HTMLElement>();
	$effect(() => {
		if (
			!panel ||
			!detailsOpen ||
			detailsError ||
			detailsLoading ||
			coffee.stocked !== true ||
			location.pathname !== '/catalog' ||
			typeof IntersectionObserver === 'undefined'
		)
			return;
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) viewedOffer();
		});
		observer.observe(panel);
		return () => observer.disconnect();
	});
	let decafPresentation = $derived(getDecafPresentation(coffee));

	const DETAIL_PREFETCH_DWELL_MS = 120;
	let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
	function cancelDetailPrefetch() {
		if (prefetchTimer) clearTimeout(prefetchTimer);
		prefetchTimer = null;
	}
	function scheduleDetailPrefetch(event: PointerEvent) {
		// A touch reports pointerenter with the tap itself, which opens the panel anyway.
		if (event.pointerType !== 'mouse' || detailsPrefetch || !loadDetails) return;
		cancelDetailPrefetch();
		prefetchTimer = setTimeout(() => {
			prefetchTimer = null;
			detailsPrefetch = true;
		}, DETAIL_PREFETCH_DWELL_MS);
	}
	$effect(() => cancelDetailPrefetch);

	$effect(() => {
		// Only catalog summary rows opt in. Other CoffeeCard consumers stay unchanged.
		const summary = initialCoffee as CoffeeCatalog & { summarySignals?: unknown };
		void detailsRetry;
		if (
			!detailsWanted ||
			!loadDetails ||
			!summary.summarySignals ||
			hydratedSource === initialCoffee
		)
			return;
		const source = initialCoffee;
		const controller = new AbortController();
		detailsLoading = true;
		detailsError = false;
		loadDetails(controller.signal)
			.then((detail: CoffeeCatalog) => {
				if (controller.signal.aborted) return;
				detailsLoading = false;
				hydratedCoffee = detail;
				hydratedSource = source;
			})
			.catch(() => {
				if (controller.signal.aborted) return;
				detailsLoading = false;
				detailsError = true;
			});
		return () => controller.abort();
	});

	$effect(() => {
		setTimeout(async () => {
			try {
				const module = await import('$lib/components/TastingNotesRadar.svelte');
				TastingNotesRadar = module.default;
				radarComponentLoading = false;
			} catch (error) {
				console.error('Failed to load radar component:', error);
				radarComponentLoading = false;
			}
		}, 250);
	});

	let tastingNotes = $derived(parseTastingNotes(coffee.ai_tasting_notes));
	let priceTiers = $derived(parsePriceTiers(coffee.price_tiers));
	let displayPrice = $derived(getDisplayPrice(coffee));
	let priceText = $derived(
		displayPrice != null ? formatPricePerLb(displayPrice) : 'Price unavailable'
	);
	let hasMultiplePriceTiers = $derived((priceTiers?.length ?? 0) > 1);
	let bulkSavings = $derived(priceTiers ? getBulkSavings(priceTiers) : null);
	let purveyorScore = $derived(getPurveyorScoreSummary(coffee));
	let scorePercent = $derived(`${Math.round(purveyorScore.confidence * 100)}%`);
	let tierSummary = $derived.by(() => {
		if (!priceTiers || priceTiers.length < 2) return '';
		const highestTier = priceTiers[priceTiers.length - 1];
		return `${priceTiers.length} pricing tiers from ${priceTiers[0].min_lbs}+ lb to ${highestTier.min_lbs}+ lb`;
	});
	let savingsSummary = $derived.by(() => {
		if (!bulkSavings || !priceTiers) return '';
		const highestTier = priceTiers[priceTiers.length - 1];
		return `Save up to ${bulkSavings.percentOff}% at ${highestTier.min_lbs}+ lb`;
	});
	let locationSummary = $derived.by(
		() =>
			[coffee.country, coffee.region].filter(Boolean).join(', ') ||
			coffee.continent ||
			'Origin unavailable'
	);
	let variety = $derived(varietyDisplay(coffee));
	let longLocationSummary = $derived.by(
		() =>
			[coffee.continent, coffee.country, coffee.region].filter(Boolean).join(' > ') ||
			'Origin unavailable'
	);
	let freshnessSummary = $derived.by(() => {
		if (coffee.stocked_date) return `Stocked ${coffee.stocked_date}`;
		if (coffee.arrival_date) return `Arrived ${coffee.arrival_date}`;
		if (coffee.stocked === true) return 'In stock';
		if (coffee.stocked === false) return 'Out of stock';
		return 'Availability unknown';
	});
	let supplierName = $derived(formatSourceName(coffee.source) || 'Unknown supplier');
	let processAnalysis = $derived.by(() =>
		buildProcessAnalysis(coffee as CoffeeWithStructuredProcess)
	);
	let proofBadges = $derived.by(() => {
		const coffeeWithProof = coffee as CoffeeWithStructuredProcess;
		const proof = coffeeWithProof.proof ?? createCatalogProofSummary(coffee as CatalogProofInput);
		return getCatalogProofBadges(proof);
	});
	let tastingPreview = $derived.by(() => {
		if (!tastingNotes) return [];
		return [
			tastingNotes.flavor,
			tastingNotes.acidity,
			tastingNotes.sweetness,
			tastingNotes.body,
			tastingNotes.fragrance_aroma
		]
			.filter((note) => note?.tag)
			.slice(0, 3);
	});
	let availableDetailTabs = $derived(
		detailTabs.filter((tab) => tab.id !== 'matches' || showSimilarComparisonAction)
	);
	let catalogLinkHref = $derived.by(() => {
		const params = new URLSearchParams({ coffee: String(coffee.id) });

		if (coffee.wholesale) {
			params.set('showWholesale', 'true');
		}

		return `/catalog?${params.toString()}`;
	});

	function formatAdditives(additives: string[] | null | undefined): string | null {
		if (!additives?.length) return null;
		const cleaned = additives
			.map((additive) => normalizeProcessDisplayValue(additive))
			.filter((additive): additive is string => Boolean(additive));
		if (cleaned.length === 0) return null;

		const disclosedAdditives = cleaned.filter((additive) => additive.toLowerCase() !== 'none');
		if (disclosedAdditives.length === 0) {
			return 'No additives disclosed';
		}

		return `Additives disclosed: ${disclosedAdditives.map(formatProcessDisplayValue).join(', ')}`;
	}

	function formatDisclosureLabel(value: string | null | undefined): string | null {
		const cleaned = normalizeProcessDisplayValue(value);
		if (!cleaned) return null;
		const labels: Record<string, string> = {
			high_detail: 'High-detail disclosure',
			structured: 'Structured disclosure',
			minimal: 'Minimal disclosure'
		};
		return labels[cleaned] ?? formatProcessDisplayValue(cleaned);
	}

	function formatConfidenceLabel(confidence: number | null | undefined): string | null {
		if (confidence === undefined || confidence === null) return null;
		if (confidence >= 0.9) return 'Very high confidence';
		if (confidence >= 0.8) return 'High confidence';
		if (confidence >= 0.6) return 'Moderate confidence';
		return null;
	}

	function buildProcessAnalysis(coffeeItem: CoffeeWithStructuredProcess): ProcessAnalysis | null {
		const process = coffeeItem.process ?? {
			base_method: coffeeItem.processing_base_method,
			fermentation_type: coffeeItem.fermentation_type,
			additives: coffeeItem.process_additives,
			additive_detail: coffeeItem.process_additive_detail,
			fermentation_duration_hours: coffeeItem.fermentation_duration_hours,
			drying_method: coffeeItem.drying_method,
			notes: coffeeItem.processing_notes,
			disclosure_level: coffeeItem.processing_disclosure_level,
			confidence: coffeeItem.processing_confidence,
			evidence_available: coffeeItem.processing_evidence_available
		};

		const baseMethod = normalizeProcessDisplayValue(process.base_method);
		const fermentationType = normalizeProcessDisplayValue(process.fermentation_type);
		const additiveSummary = formatAdditives(process.additives);
		const additiveDetail = normalizeProcessDisplayValue(process.additive_detail);
		const drying = dryingDisplay(coffeeItem, normalizeProcessDisplayValue(process.drying_method));
		const notes = normalizeProcessDisplayValue(process.notes);
		const disclosureLabel = formatDisclosureLabel(process.disclosure_level);
		const confidenceLabel = formatConfidenceLabel(process.confidence);
		const evidenceLabel = process.evidence_available ? 'Supplier evidence available' : null;

		const details = [
			fermentationType ? `Fermentation: ${formatProcessDisplayValue(fermentationType)}` : null,
			additiveSummary,
			additiveDetail ? `Additive detail: ${additiveDetail}` : null,
			process.fermentation_duration_hours
				? `Fermentation time: ${process.fermentation_duration_hours} hours`
				: null,
			drying.value
				? `Drying: ${formatProcessDisplayValue(drying.value)}${
						drying.supplierText ? ` (listed by supplier as: ${drying.supplierText})` : ''
					}`
				: null,
			notes
		].filter((detail): detail is string => Boolean(detail));

		if (
			!baseMethod &&
			details.length === 0 &&
			!disclosureLabel &&
			!confidenceLabel &&
			!evidenceLabel
		) {
			return null;
		}

		return {
			headline: baseMethod
				? `${formatProcessDisplayValue(baseMethod)} process transparency`
				: 'Process transparency',
			details,
			confidenceLabel,
			disclosureLabel,
			evidenceLabel
		};
	}

	function openDetails(tab: DetailTab = 'overview') {
		onDetailOpen?.();
		activeTab = tab;
		// A detail that failed to load while the pointer rested here is tried again.
		if (detailsError) detailsRetry += 1;
		detailsShown = true;
		detailsOpen = true;
		coffeeDetailFocus.claim(detailOwner);
	}

	function closeDetails() {
		coffeeDetailFocus.release(detailOwner);
		detailsOpen = false;
		// Closing cancels a detail that is still loading, however it was started.
		detailsPrefetch = false;
		activeTab = 'overview';
		onDetailClose?.();
	}

	function handleCardKeydown(event: KeyboardEvent) {
		if (!enableDetails) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			openDetails();
		}
	}
</script>

{#if !detailOnly}
	<article
		class="group relative flex h-full flex-col rounded-lg bg-surface-canvas p-4 text-left shadow-sm ring-1 transition-all focus-within:ring-2 focus-within:ring-accent/60 hover:shadow-md hover:ring-accent/50 {highlighted
			? 'border-l-4 border-accent ring-accent/40'
			: 'ring-line'} {compact ? 'gap-3' : 'gap-4'}"
	>
		{#if enableDetails}
			<button
				type="button"
				class="absolute inset-0 z-0 cursor-pointer rounded-lg focus:outline-none"
				aria-label={`View details for ${coffee.name}`}
				onclick={() => openDetails()}
				onkeydown={handleCardKeydown}
				onpointerenter={scheduleDetailPrefetch}
				onpointerleave={cancelDetailPrefetch}
				onfocus={(event) => {
					// Keyboard focus only: a click focuses the card and opens it anyway.
					if (loadDetails && event.currentTarget.matches(':focus-visible')) detailsPrefetch = true;
				}}
			></button>
		{/if}

		<div
			class="pointer-events-none relative z-10 flex h-full flex-col {compact ? 'gap-3' : 'gap-4'}"
		>
			{#if annotation}
				<p class="max-h-[3.4rem] overflow-hidden text-sm italic leading-relaxed text-muted">
					{annotation}
				</p>
			{/if}

			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h3 class="{compact ? 'text-sm' : 'text-base'} font-semibold leading-snug text-ink">
						{coffee.name}
					</h3>
					<div class="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-sm">
						<span class="break-words font-medium text-organic-rust">{supplierName}</span>
						{#if coffee.wholesale}
							<span
								class="rounded-full bg-intelligence-subtle px-2 py-0.5 text-[10px] font-semibold text-intelligence"
							>
								Wholesale
							</span>
						{/if}
					</div>
				</div>
				<div class="shrink-0 text-right">
					<div class="{compact ? 'text-sm' : 'text-lg'} font-bold text-ink">{priceText}</div>
					{#if hasMultiplePriceTiers}
						<div class="text-[11px] text-muted">{priceTiers?.length} tiers</div>
					{/if}
					{#if priceContext}
						<div
							class="mt-0.5 text-[11px] font-medium {priceContextColorClass(priceContext.tier)}"
							title="Price relative to {coffee.country ?? 'origin'} median across all stocked lots"
						>
							{priceContext.label}
						</div>
					{/if}
				</div>
			</div>

			<div class="flex items-center justify-between gap-3 border-y border-line py-2">
				<div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
					<span>
						<span class="font-medium text-ink">Origin</span>
						{locationSummary}
					</span>
					{#if coffee.processing}
						<span>
							<span class="font-medium text-ink">Process</span>
							{coffee.processing}
						</span>
					{/if}
					<DecafBadge presentation={decafPresentation} />
					<span>
						<span class="font-medium text-ink">Freshness</span>
						{freshnessSummary}
					</span>
				</div>
				<div
					class="flex shrink-0 items-center gap-1.5 text-xs"
					title="Purveyor Score"
					aria-label={`Purveyor Score ${purveyorScore.score} ${purveyorScore.tier}`}
				>
					<span class="h-2 w-2 rounded-full bg-accent"></span>
					<span class="sr-only">Purveyor Score</span>
					<span class="font-semibold text-ink">{purveyorScore.score}</span>
					<span class="text-muted">{purveyorScore.tier}</span>
				</div>
			</div>

			{#if tastingPreview.length > 0}
				<div class="flex flex-wrap gap-x-3 gap-y-1.5" aria-label="Tasting preview">
					{#each tastingPreview as note}
						<span class="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
							<span
								class="h-2 w-2 rounded-full ring-1 ring-line"
								style:background-color={note.color}
							></span>
							{note.tag}
							{note.score ? `(${note.score}/5)` : ''}
						</span>
					{/each}
				</div>
			{/if}

			{#if !compact && coffee.ai_description}
				<p
					class="max-h-[3.4rem] overflow-hidden border-l-4 border-accent pl-3 text-xs leading-relaxed text-muted"
				>
					{coffee.ai_description}
				</p>
			{/if}

			<div class="mt-auto flex items-center justify-between gap-2 pt-1 text-muted">
				{#if cardAction}
					<a
						href={cardAction.href}
						class="pointer-events-auto inline-flex h-8 items-center rounded-md border border-line px-3 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
						aria-label={cardAction.ariaLabel}
						onclick={(event) => event.stopPropagation()}
					>
						{cardAction.label}
					</a>
				{/if}
				{#if showSimilarComparisonAction}
					<button
						type="button"
						class="pointer-events-auto inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-accent/10 hover:text-accent"
						aria-label={canUseBeanMatching
							? `Compare matches for ${coffee.name}`
							: `Unlock matches for ${coffee.name}`}
						title={canUseBeanMatching ? 'Compare matches' : 'Unlock matches'}
						onclick={(event) => {
							event.stopPropagation();
							openDetails('matches');
						}}
					>
						<svg
							class="h-4 w-4"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							aria-hidden="true"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M7 7h10M7 7l3-3M7 7l3 3M17 17H7m10 0l-3-3m3 3l-3 3"
							/>
						</svg>
					</button>
				{:else if !cardAction}
					<span></span>
				{/if}

				{#if onToggleCompare}
					<button
						type="button"
						class="pointer-events-auto inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors hover:bg-accent/10 {compareSelected
							? 'text-accent'
							: 'text-muted hover:text-accent'}"
						aria-label={compareSelected
							? `Remove ${coffee.name} from comparison`
							: `Add ${coffee.name} to comparison`}
						aria-pressed={compareSelected}
						title={compareSelected ? 'Remove from comparison' : 'Add to comparison'}
						onclick={(event) => {
							event.stopPropagation();
							onToggleCompare(coffee);
						}}
					>
						<svg
							class="h-4 w-4"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							aria-hidden="true"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M9 4H5a1 1 0 00-1 1v14a1 1 0 001 1h4m6-16h4a1 1 0 011 1v14a1 1 0 01-1 1h-4M12 3v18"
							/>
						</svg>
						{compareSelected ? 'Comparing' : 'Compare'}
					</button>
				{/if}

				{#if onToggleTrack}
					<button
						type="button"
						class="pointer-events-auto inline-flex size-8 items-center justify-center rounded-md transition-colors hover:bg-accent/10 {tracked
							? 'text-accent'
							: 'text-muted hover:text-accent'}"
						aria-label={tracked ? `Untrack ${coffee.name}` : `Track ${coffee.name}`}
						aria-pressed={tracked}
						title={tracked ? 'Remove from watchlist' : 'Add to watchlist'}
						onclick={(event) => {
							event.stopPropagation();
							onToggleTrack(coffee.id as unknown as number);
						}}
					>
						<svg
							class="h-4 w-4"
							fill={tracked ? 'currentColor' : 'none'}
							stroke="currentColor"
							viewBox="0 0 24 24"
							aria-hidden="true"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
							/>
						</svg>
					</button>
				{/if}
				<div class="flex items-center gap-2">
					{#if coffee.link}
						<a
							href={coffee.link}
							target="_blank"
							rel="noopener noreferrer"
							class="pointer-events-auto inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-accent/10 hover:text-accent"
							aria-label={`Open supplier page for ${coffee.name}`}
							title="Open supplier page"
							onclick={(event) => event.stopPropagation()}
						>
							<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
								/>
							</svg>
						</a>
					{/if}
					<span
						class="inline-flex size-8 items-center justify-center rounded-md transition-colors group-hover:bg-accent/10 group-hover:text-accent"
						aria-hidden="true"
					>
						<svg
							class="h-4 w-4 transition-transform group-hover:translate-x-0.5"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M9 5l7 7-7 7"
							/>
						</svg>
					</span>
				</div>
			</div>
		</div>
	</article>
{/if}

{#if detailsOpen}
	<div
		class="pointer-events-none fixed inset-0 z-[70] flex w-full items-end justify-end overflow-hidden md:items-stretch"
		data-coffee-detail-layer
	>
		<div
			bind:this={panel}
			use:detailDialog={closeDetails}
			use:dismissOnOutsidePointer={closeDetails}
			role="dialog"
			tabindex="-1"
			class="pointer-events-auto flex h-[calc(100dvh-4.5rem)] max-h-[calc(100dvh-4.5rem)] min-h-0 w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-l border-line bg-surface-canvas shadow-2xl sm:max-w-xl md:h-[100dvh] md:max-h-[100dvh] md:rounded-none xl:max-w-2xl"
			aria-labelledby="coffee-detail-title-{coffee.id}"
		>
			<header
				class="max-w-full shrink-0 overflow-hidden border-b border-line bg-surface-canvas px-4 py-4 md:px-6"
			>
				<div class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:gap-4">
					<div class="min-w-0">
						<p class="text-xs font-semibold text-organic-rust">
							{supplierName}
						</p>
						<h2
							id="coffee-detail-title-{coffee.id}"
							class="mt-1 break-words text-xl font-semibold leading-tight tracking-tight text-ink sm:text-2xl"
						>
							{coffee.name}
						</h2>
						<p class="mt-1 break-words text-sm text-muted">{longLocationSummary}</p>
						{#if coffee.link || showCatalogLink}
							<div class="mt-2 flex flex-wrap items-center gap-3 text-sm">
								{#if coffee.link}
									<a
										href={coffee.link}
										target="_blank"
										rel="noopener noreferrer"
										class="inline-flex items-center gap-1 font-semibold text-accent transition-colors hover:underline"
									>
										Buy from {supplierName}
										<svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
											/>
										</svg>
									</a>
								{/if}
								{#if showCatalogLink}
									<a
										href={catalogLinkHref}
										class="font-semibold text-muted transition-colors hover:text-accent hover:underline"
									>
										View in catalog
									</a>
								{/if}
							</div>
						{/if}
						{#if addToPortfolioHref || onToggleTrack}
							<div class="mt-3 flex flex-wrap items-center gap-2">
								{#if addToPortfolioHref}
									<a href={addToPortfolioHref} class={detailActionClass}>
										<svg
											class="h-3.5 w-3.5"
											fill="none"
											stroke="currentColor"
											viewBox="0 0 24 24"
											aria-hidden="true"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M12 5v14M5 12h14"
											/>
										</svg>
										Add to portfolio
									</a>
								{/if}
								{#if onToggleTrack}
									<button
										type="button"
										class="{detailActionClass} {tracked ? 'border-accent/60 text-accent' : ''}"
										aria-pressed={tracked}
										title="Tracked lots report price moves and delistings on your dashboard and in the Market Index watchlist."
										onclick={() => onToggleTrack(coffee.id as unknown as number)}
									>
										<svg
											class="h-3.5 w-3.5"
											fill={tracked ? 'currentColor' : 'none'}
											stroke="currentColor"
											viewBox="0 0 24 24"
											aria-hidden="true"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
											/>
										</svg>
										{tracked ? 'Tracking lot' : 'Track lot'}
									</button>
								{/if}
							</div>
						{/if}
					</div>
					<button
						type="button"
						class="min-h-11 shrink-0 whitespace-nowrap rounded-md border border-line px-3 py-2 text-sm font-semibold text-muted transition-colors hover:border-accent hover:text-accent"
						onclick={closeDetails}
					>
						{detailCloseLabel}
					</button>
				</div>
				{#if !detailContent}
					<div
						class="mt-4 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
						role="tablist"
						aria-label="Coffee detail tabs"
					>
						{#each availableDetailTabs as tab}
							<button
								type="button"
								role="tab"
								aria-selected={activeTab === tab.id}
								class="shrink-0 rounded-md px-3 py-2 text-sm font-semibold transition-colors {activeTab ===
								tab.id
									? 'bg-accent text-ink'
									: 'border border-line text-muted hover:border-accent hover:text-accent'}"
								onclick={() => (activeTab = tab.id)}
							>
								{tab.label}
							</button>
						{/each}
					</div>
				{/if}
			</header>
			{#if detailNotice}<p
					class="shrink-0 border-b border-line bg-surface-panel px-4 py-3 text-xs leading-relaxed text-muted md:px-6"
				>
					{detailNotice}
				</p>{/if}

			<div
				class="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-panel/45 px-4 py-5 md:px-6"
				data-coffee-detail-scroll-region
			>
				{#if detailsLoading}
					<p role="status" class="text-sm text-muted">Loading coffee details…</p>
				{:else if detailsError}
					<p role="alert" class="text-sm text-muted">Coffee details could not be loaded.</p>
					<button
						type="button"
						class="mt-3 rounded-md border border-line px-3 py-2 text-sm font-semibold text-ink"
						onclick={() => (detailsRetry += 1)}>Try again</button
					>
				{:else if detailContent}
					{@render detailContent()}
				{:else if activeTab === 'overview'}
					<div class="grid gap-4 lg:grid-cols-[1fr_20rem]">
						<div class="space-y-4">
							<div class="rounded-lg border border-line bg-surface-panel p-4">
								<p class="text-xs font-semibold text-muted">Sourcing snapshot</p>
								<dl class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
									<div>
										<dt class="font-semibold text-ink">Origin</dt>
										<dd class="text-muted">{longLocationSummary}</dd>
									</div>
									<div>
										<dt class="font-semibold text-ink">Process</dt>
										<dd class="flex flex-wrap items-center gap-2 text-muted">
											{coffee.processing ?? 'Not disclosed'}
											<DecafBadge presentation={decafPresentation} />
										</dd>
									</div>
									<div>
										<dt class="font-semibold text-ink">Availability</dt>
										<dd class="text-muted">{freshnessSummary}</dd>
									</div>
									<div>
										<dt class="font-semibold text-ink">Importer type</dt>
										<dd class="text-muted">{coffee.type ?? 'Not disclosed'}</dd>
									</div>
									{#if variety.value}
										<div>
											<dt class="font-semibold text-ink">Variety</dt>
											<dd class="text-muted">{variety.value}</dd>
											{#if variety.supplierText}
												<dd class="mt-0.5 text-xs text-muted">
													Listed by supplier as: {variety.supplierText}
												</dd>
											{/if}
										</div>
									{/if}
									{#if coffee.grade}
										<div>
											<dt class="font-semibold text-ink">Grade / elevation</dt>
											<dd class="text-muted">{coffee.grade}</dd>
										</div>
									{/if}
								</dl>
							</div>
							{#if annotation}
								<div class="rounded-lg border border-line bg-surface-panel p-4">
									<p class="text-xs font-semibold text-organic-rust">AI recommendation note</p>
									<p class="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">
										{annotation}
									</p>
								</div>
							{/if}
							{#if coffee.ai_description}
								<div class="rounded-lg border border-line bg-surface-panel p-4">
									<p class="text-xs font-semibold text-muted">Catalog note</p>
									<p class="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">
										{coffee.ai_description}
									</p>
								</div>
							{/if}
						</div>

						<aside class="space-y-4">
							<div class="rounded-lg border border-line bg-surface-panel p-4">
								<p class="text-xs font-semibold text-muted">Purveyor Score</p>
								<div class="mt-2 flex items-baseline gap-2">
									<span class="text-4xl font-bold text-ink">{purveyorScore.score}</span>
									<span class="font-semibold text-accent">{purveyorScore.tier}</span>
								</div>
								<p class="mt-2 text-sm text-muted">Input confidence: {scorePercent}</p>
								<p class="mt-3 text-xs leading-relaxed text-muted">
									A proprietary metadata and listing-intelligence score. It rewards structured,
									comparable sourcing facts and does not rate cup quality or certify suppliers.
								</p>
							</div>
							<div class="rounded-lg border border-line bg-surface-panel p-4">
								<p class="text-xs font-semibold text-muted">Proof families</p>
								{#if proofBadges.length > 0}
									<div class="mt-3 flex flex-wrap gap-2">
										{#each proofBadges as badge (badge.key)}
											<span
												class="rounded-full bg-accent-subtle/15 px-2.5 py-1 text-xs font-semibold text-ink"
												title={badge.title}
											>
												{badge.label}
											</span>
										{/each}
									</div>
								{:else}
									<p class="mt-2 text-sm text-muted">No proof-family signals are available yet.</p>
								{/if}
							</div>
						</aside>
					</div>
				{:else if activeTab === 'taste-process'}
					<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
						<div class="space-y-4">
							{#if processAnalysis}
								<div class="rounded-lg border border-line bg-surface-panel p-4">
									<div class="flex flex-wrap items-center gap-2">
										<p class="text-xs font-semibold text-organic-rust">Process transparency</p>
										<DecafBadge presentation={decafPresentation} />
									</div>
									<h3 class="mt-1 font-semibold text-ink">{processAnalysis.headline}</h3>
									{#if processAnalysis.details.length > 0}
										<ul class="mt-3 space-y-2 text-sm text-muted">
											{#each processAnalysis.details as detail}
												<li>{detail}</li>
											{/each}
										</ul>
									{/if}
									<div class="mt-3 flex flex-wrap gap-2">
										{#if processAnalysis.disclosureLabel}
											<span
												class="rounded-full bg-surface-raised px-2 py-1 text-xs text-muted ring-1 ring-line"
											>
												{processAnalysis.disclosureLabel}
											</span>
										{/if}
										{#if processAnalysis.confidenceLabel}
											<span
												class="rounded-full bg-surface-raised px-2 py-1 text-xs text-muted ring-1 ring-line"
											>
												{processAnalysis.confidenceLabel}
											</span>
										{/if}
										{#if processAnalysis.evidenceLabel}
											<span
												class="rounded-full bg-surface-raised px-2 py-1 text-xs text-muted ring-1 ring-line"
											>
												{processAnalysis.evidenceLabel}
											</span>
										{/if}
									</div>
								</div>
							{:else}
								<div class="rounded-lg border border-line bg-surface-panel p-4">
									<h3 class="font-semibold text-ink">Process transparency unavailable</h3>
									<p class="mt-1 text-sm text-muted">
										This listing has not disclosed enough structured process metadata for a deeper
										process summary.
									</p>
								</div>
							{/if}

							{#if tastingPreview.length > 0}
								<div class="rounded-lg border border-line bg-surface-panel p-4">
									<p class="text-xs font-semibold text-muted">Tasting cues</p>
									<div class="mt-3 flex flex-wrap gap-2">
										{#each tastingPreview as note}
											<span
												class="rounded-full bg-accent-subtle/15 px-3 py-1.5 text-sm font-medium text-ink"
											>
												{note.tag}
												{note.score ? `(${note.score}/5)` : ''}
											</span>
										{/each}
									</div>
								</div>
							{/if}
						</div>
						<div class="rounded-lg border border-line bg-surface-panel p-4">
							<p class="text-xs font-semibold text-muted">Tasting profile</p>
							<div class="mt-3">
								{#if tastingNotes}
									{#if radarComponentLoading}
										<ChartSkeleton height="280px" title="Loading tasting profile..." />
									{:else if TastingNotesRadar}
										<TastingNotesRadar {tastingNotes} size={280} responsive={true} lazy={true} />
									{/if}
								{:else}
									<p class="text-sm text-muted">No structured tasting profile is available yet.</p>
								{/if}
							</div>
						</div>
					</div>
				{:else if activeTab === 'pricing'}
					<div class="space-y-4">
						<div class="rounded-lg border border-line bg-surface-panel p-4">
							<p class="text-xs font-semibold text-muted">
								{hasMultiplePriceTiers ? 'Starts at' : 'Price'}
							</p>
							<div class="mt-1 text-3xl font-bold text-ink">{priceText}</div>
							{#if savingsSummary}
								<p class="mt-2 text-sm font-semibold text-success">{savingsSummary}</p>
							{/if}
							{#if tierSummary}
								<p class="mt-1 text-sm text-muted">{tierSummary}</p>
							{/if}
						</div>
						{#if priceTiers && priceTiers.length > 0}
							<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
								{#each priceTiers as tier (tier.min_lbs)}
									<div class="rounded-lg border border-line bg-surface-panel p-4">
										<div class="text-xs font-semibold text-muted">
											{tier.min_lbs}+ lb
										</div>
										<div class="mt-1 text-lg font-semibold text-ink">
											{formatPricePerLb(tier.price)}
										</div>
									</div>
								{/each}
							</div>
						{/if}
						{#if priceTiers || (displayPrice !== null && Number.isFinite(displayPrice) && displayPrice > 0)}
							{#key coffee.id}
								<LotEconomics
									source={{
										kind: 'catalog',
										tiers: priceTiers,
										listed: displayPrice,
										stocked: coffee.stocked
									}}
								/>
							{/key}
						{:else}
							<p class="text-sm text-muted">
								No price for this lot. <a
									class="text-ink underline"
									href="/tools/green-to-roasted-cost">Use a supplier quote instead</a
								>
							</p>
						{/if}
						{#if showPriceHistory}
							<PriceHistorySparkline coffeeId={Number(coffee.id)} />
						{:else}
							<div class="rounded-lg border border-line bg-surface-panel p-4">
								<p class="text-xs font-semibold text-intelligence">Member price history</p>
								<p class="mt-1 text-sm text-muted">
									See how this coffee's price has moved, with tier changes marked, with a
									membership.
								</p>
								<a
									href="/subscription"
									class="mt-3 inline-flex text-sm font-semibold text-link hover:text-accent"
								>
									Compare plans <span aria-hidden="true">→</span>
								</a>
							</div>
						{/if}
					</div>
				{:else if activeTab === 'matches'}
					{#if canUseBeanMatching}
						<SimilarCoffeePanel {coffee} />
					{:else}
						<div class="rounded-lg border border-line bg-surface-panel p-5">
							<p class="text-xs font-semibold text-intelligence">Member comparison</p>
							<h3 class="mt-1 text-lg font-semibold text-ink">Unlock similar coffee matches</h3>
							<p class="mt-2 text-sm leading-relaxed text-muted">
								Parchment Intelligence compares origin, process, tasting, and canonical pricing
								signals. Treat matches as sourcing leads, not accepted identity claims.
							</p>
							<a
								href="/subscription"
								class="mt-4 inline-flex rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
							>
								Compare paid products
							</a>
						</div>
					{/if}
				{/if}
			</div>
		</div>
	</div>
{/if}
