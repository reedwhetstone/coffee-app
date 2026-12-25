<script lang="ts">
	import { goto } from '$app/navigation';
	import { filterStore } from '$lib/stores/filterStore';
	import CoffeeCard from '$lib/components/CoffeeCard.svelte';
	import { loadCatalogCoffeeDetail } from '$lib/catalog/loadCatalogCoffeeDetail';
	import { addCatalogCoffeeHref } from '$lib/portfolio/add-from-catalog';
	import type { CoffeeCatalog } from '$lib/types/component.types';
	import type { LotPriceContext, OriginPriceStats } from '$lib/catalog/priceContext';
	import CatalogEmptyState from '$lib/components/catalog/filters/CatalogEmptyState.svelte';
	import type { ActiveCatalogFilter, CatalogFilterSnapshot } from '$lib/catalog/filterModel';

	interface Pagination {
		page: number;
		limit: number;
		total: number;
		totalPages: number;
		hasNext: boolean;
		hasPrev: boolean;
	}

	interface Props {
		layout?: 'grid' | 'rail';
		isSignedIn: boolean;
		displayData: CoffeeCatalog[];
		isLoadingMore: boolean;
		isRefetching: boolean;
		activePagination: Pagination;
		activeOriginStats: OriginPriceStats | null;
		trackedIds: Set<number>;
		canUseBeanMatching: boolean;
		canViewPriceHistory: boolean;
		canUseSourcingIntelligence: boolean;
		/** Signed-in accounts that keep a portfolio get an "Add to portfolio" action on each coffee. */
		canAddToPortfolio?: boolean;
		trackedOnlyView: boolean;
		trackedLotsKnown: boolean;
		deepLinkCoffeeId: number | null;
		filteredDataLength: number;
		displayLimit: number;
		getCardPriceContext: (coffee: CoffeeCatalog) => LotPriceContext | null;
		catalogCoffeeId: (coffee: unknown) => number | null;
		catalogCoffeeCardKey: (coffee: CoffeeCatalog) => string;
		onToggleTrack: (catalogId: number) => Promise<void>;
		compareIds?: Set<number>;
		onToggleCompare?: (coffee: CoffeeCatalog) => void;
		/** The active filters, for the empty state's "remove this filter" suggestions. */
		activeFilters?: ActiveCatalogFilter[];
		filterSnapshot?: CatalogFilterSnapshot;
		/** True while the rows for those filters are still being read. */
		resultsPending?: boolean;
		onRemoveFilter?: (filter: ActiveCatalogFilter) => void;
	}

	let {
		layout = 'grid',
		isSignedIn,
		displayData,
		isLoadingMore,
		isRefetching,
		activePagination,
		activeOriginStats,
		trackedIds,
		canUseBeanMatching,
		canViewPriceHistory,
		canUseSourcingIntelligence,
		canAddToPortfolio = false,
		trackedOnlyView,
		trackedLotsKnown,
		deepLinkCoffeeId,
		filteredDataLength,
		displayLimit,
		getCardPriceContext,
		catalogCoffeeId,
		catalogCoffeeCardKey,
		onToggleTrack,
		compareIds = new Set<number>(),
		onToggleCompare = undefined,
		activeFilters = [],
		filterSnapshot = {
			filters: {},
			showWholesale: true,
			wholesaleOnly: false,
			includeUnstocked: false
		},
		resultsPending = false,
		onRemoveFilter = undefined
	}: Props = $props();
</script>

<div class="space-y-4">
	<!--
		Stale-while-revalidate: keep the already-visible rows on screen while a new
		query is pending. A subtle non-interactive scrim plus a slight dim signals
		the refetch without blanking the page or blocking card interactions.
	-->
	<div class="relative flex-1">
		{#if isRefetching}
			<div
				class="pointer-events-none absolute inset-0 z-10 rounded-lg bg-surface-canvas/40"
				aria-hidden="true"
			></div>
		{/if}
		<div
			class="transition-opacity duration-200"
			class:opacity-60={isRefetching}
			aria-busy={isRefetching}
		>
			{#if !displayData || displayData.length === 0}
				<div class="rounded-lg border border-line bg-surface-panel p-6 text-center">
					{#if trackedOnlyView}
						{#if trackedLotsKnown}
							<h2 class="text-lg font-semibold text-ink">No tracked lots to show</h2>
							<p class="mx-auto mt-2 max-w-2xl text-sm text-muted">
								Track coffees from the full catalog to build a watchlist here.
							</p>
						{:else}
							<h2 class="text-lg font-semibold text-ink">Watchlist temporarily unavailable</h2>
							<p class="mx-auto mt-2 max-w-2xl text-sm text-muted">
								Tracked-lot status could not be loaded. Refresh to try again.
							</p>
						{/if}
						<a
							href="/catalog"
							class="mt-4 inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink transition-all duration-200 hover:bg-opacity-90"
						>
							Show full catalog
						</a>
					{:else if activePagination.total > 0}
						<!-- Coffees match, so the filters are fine: an old link or a coffee selling out
							leads past the last page. -->
						<h2 class="text-lg font-semibold text-ink">This page is past the end of the list</h2>
						<p class="mx-auto mt-2 max-w-2xl text-sm text-muted">
							{activePagination.total === 1
								? '1 coffee is on an earlier page.'
								: `${activePagination.total.toLocaleString()} coffees are on earlier pages.`}
						</p>
						<button
							type="button"
							onclick={() => filterStore.loadPage(1)}
							class="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink transition-all duration-200 hover:bg-opacity-90"
						>
							Go to the first page
						</button>
					{:else}
						<CatalogEmptyState
							filters={activeFilters}
							snapshot={filterSnapshot}
							pending={resultsPending}
							onRemove={(filter) => onRemoveFilter?.(filter)}
							onClearAll={filterStore.clearFilters}
						/>
					{/if}
				</div>
			{:else}
				{#if activeOriginStats}
					{@const stats = activeOriginStats}
					<div
						class="rounded-lg border border-line bg-surface-panel px-4 py-3"
						aria-label="Origin price context"
					>
						<p class="text-xs font-semibold text-accent">
							{stats.origin} supply context
						</p>
						<div class="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
							<span class="text-muted">
								Median
								<span class="font-semibold text-ink">${stats.median.toFixed(2)}/lb</span>
							</span>
							<span class="text-muted">
								Range
								<span class="font-medium text-ink"
									>${stats.min.toFixed(2)} – ${stats.max.toFixed(2)}</span
								>
							</span>
							<span class="text-muted">
								<span class="font-medium text-ink">{stats.supplier_count}</span>
								{stats.supplier_count === 1 ? 'supplier' : 'suppliers'}
							</span>
							<span class="text-muted">
								<span class="font-medium text-ink">{stats.sample_size}</span> priced lots across all
								suppliers
							</span>
						</div>
					</div>
				{/if}
				<div
					class="grid grid-cols-1 gap-4 {layout === 'rail'
						? ''
						: 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'}"
				>
					{#each isSignedIn ? displayData : displayData.slice(0, 15) as coffee (catalogCoffeeCardKey(coffee))}
						<CoffeeCard
							{coffee}
							loadDetails={(signal) => loadCatalogCoffeeDetail(Number(coffee.id), signal)}
							showSimilarComparisonAction={true}
							{canUseBeanMatching}
							{canViewPriceHistory}
							priceContext={getCardPriceContext(coffee)}
							tracked={trackedIds.has((coffee as unknown as { id: number }).id)}
							onToggleTrack={canUseSourcingIntelligence ? onToggleTrack : undefined}
							{onToggleCompare}
							compareSelected={compareIds.has(Number(coffee.id))}
							initialDetailsOpen={deepLinkCoffeeId === catalogCoffeeId(coffee)}
							addToPortfolioHref={canAddToPortfolio
								? addCatalogCoffeeHref(Number(coffee.id))
								: undefined}
						/>
					{/each}

					{#if isLoadingMore}
						<div class="flex justify-center p-4">
							<div
								class="h-8 w-8 animate-spin rounded-full border-4 border-accent/30 border-t-accent"
							></div>
						</div>
					{/if}

					{#if !isSignedIn && (activePagination.total > 15 || displayData.length >= 15)}
						<div class="col-span-full mt-2">
							<div
								class="rounded-lg bg-surface-panel px-8 py-10 text-center shadow-sm ring-1 ring-accent/30"
							>
								<p class="mb-1 text-sm font-medium text-warning-strong">
									You're viewing 15 of {activePagination.total || displayData.length} specialty coffees
								</p>
								<h3 class="mb-2 text-xl font-semibold text-ink">Keep going with a free account</h3>
								<p class="mb-6 text-sm text-muted">
									Create a free account to browse the full catalog, inspect more supply evidence,
									and continue from public market discovery.
								</p>
								<div class="flex flex-col items-center justify-center gap-3 sm:flex-row">
									<button
										onclick={() => goto('/auth')}
										class="rounded-md bg-accent px-6 py-2.5 text-sm font-medium text-ink shadow-sm transition-all duration-200 hover:bg-opacity-90"
									>
										Create free account
									</button>
									<button
										onclick={() => goto('/subscription')}
										class="rounded-md border border-accent px-6 py-2.5 text-sm font-medium text-accent transition-all duration-200 hover:bg-accent hover:text-ink"
									>
										See products
									</button>
								</div>
							</div>
						</div>
					{/if}

					{#if isSignedIn && activePagination.totalPages > 1}
						<div class="col-span-full flex items-center justify-center gap-4 p-4">
							<button
								onclick={() => filterStore.loadPrevPage()}
								disabled={!activePagination.hasPrev || $filterStore.isLoading || isRefetching}
								class="rounded-md border border-accent px-4 py-2 text-sm font-medium text-accent transition-all duration-200 hover:bg-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
							>
								Previous
							</button>

							<span class="text-sm text-muted">
								Page {activePagination.page} of {activePagination.totalPages}
								({activePagination.total} total items)
							</span>

							<button
								onclick={() => filterStore.loadNextPage()}
								disabled={!activePagination.hasNext || $filterStore.isLoading || isRefetching}
								class="rounded-md border border-accent px-4 py-2 text-sm font-medium text-accent transition-all duration-200 hover:bg-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
							>
								Next
							</button>
						</div>
					{/if}

					{#if isSignedIn && !$filterStore.pagination.totalPages && !isLoadingMore && displayLimit < filteredDataLength}
						<div class="flex justify-center p-4">
							<p class="text-sm text-ink">Scroll for more coffees...</p>
						</div>
					{/if}

					{#if isSignedIn && !$filterStore.pagination.totalPages && displayLimit >= filteredDataLength && filteredDataLength > 0}
						<div class="flex justify-center p-4">
							<p class="text-sm text-ink">No more coffees to load</p>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>
