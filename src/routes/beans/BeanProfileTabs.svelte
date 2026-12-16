<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { prepareDateForAPI } from '$lib/utils/dates';
	import type { TastingNotes } from '$lib/types/coffee.types';
	import type { InventoryWithCatalog } from '$lib/types/component.types';
	import OverviewTab from './tabs/OverviewTab.svelte';
	import CuppingTab from './tabs/CuppingTab.svelte';
	import RoastingTab from './tabs/RoastingTab.svelte';
	import AnalyticsTab from './tabs/AnalyticsTab.svelte';
	import { INVENTORY_DELETE_CONFIRMATION } from './deleteBean';
	import { mergeInventoryMutationProjection } from './inventoryMutationProjection';
	import { page } from '$app/state';
	import PriceHistorySparkline from '$lib/components/catalog/PriceHistorySparkline.svelte';
	import { canViewPriceHistoryFor, type PriceHistoryAuth } from '$lib/catalog/priceHistoryAccess';
	import type { PortfolioPanelTab } from '$lib/portfolio/panel-url';
	import { newRoastHref } from '$lib/roast/coffee-links';
	import { planNextRoastLink } from '$lib/roast/roast-plan';
	import { logSaleLink } from '$lib/roast/roast-batches';

	let {
		selectedBean,
		role,
		canManagePortfolio = false,
		embedded = false,
		sharedView = false,
		tab = undefined,
		onTabChange = undefined,
		onUpdate,
		onDelete
	} = $props<{
		selectedBean: InventoryWithCatalog;
		role?: 'viewer' | 'member' | 'admin';
		canManagePortfolio?: boolean;
		embedded?: boolean;
		/** A portfolio opened from a share link: it is someone else's coffee, so nothing is roasted from it. */
		sharedView?: boolean;
		/** The open tab, when the page keeps it in the URL. Left out, the panel keeps its own. */
		tab?: PortfolioPanelTab;
		onTabChange?: (tab: PortfolioPanelTab) => void;
		onUpdate: (bean: InventoryWithCatalog) => void;
		onDelete: (id: number) => void | Promise<void>;
	}>();

	let ownTab = $state<PortfolioPanelTab>('overview');
	let currentTab = $derived<PortfolioPanelTab>(tab ?? ownTab);

	function selectTab(next: PortfolioPanelTab) {
		ownTab = next;
		onTabChange?.(next);
	}

	// Market price history for the supplier listing this inventory came from.
	let priceHistoryCatalogId = $derived.by(() => {
		const catalog = selectedBean.coffee_catalog as { id?: number; public_coffee?: boolean } | null;
		if (!catalog || catalog.public_coffee !== true || !catalog.id) return null;
		if (!canViewPriceHistoryFor(page.data?.auth as PriceHistoryAuth | undefined)) return null;
		return Number(catalog.id);
	});
	let isEditing = $state(false);
	let editedBean = $state<InventoryWithCatalog>({} as InventoryWithCatalog);
	let processingUpdate = $state(false);
	let lastSelectedBeanId = $state<number | null>(null);

	function cloneBeanForEdit(bean: InventoryWithCatalog): InventoryWithCatalog {
		const cloned = JSON.parse(JSON.stringify(bean)) as InventoryWithCatalog;
		if (cloned.stocked === null || cloned.stocked === undefined) {
			cloned.stocked = false;
		}
		return cloned;
	}

	function isSelectedInventory(value: unknown): value is InventoryWithCatalog {
		return (
			typeof value === 'object' &&
			value !== null &&
			'id' in value &&
			(value as { id?: unknown }).id === selectedBean.id
		);
	}

	async function refreshSelectedBeanAfterConflict(): Promise<void> {
		try {
			const response = await fetch(`/api/beans?id=${selectedBean.id}`);
			if (!response.ok) throw new Error(`Refresh failed with status ${response.status}`);

			const payload = (await response.json()) as { data?: unknown };
			const refreshedBean = Array.isArray(payload.data)
				? payload.data.find((value) => isSelectedInventory(value))
				: null;
			if (!refreshedBean) throw new Error('Refresh response did not include the inventory item');

			editedBean = cloneBeanForEdit(refreshedBean);
			lastSelectedBeanId = refreshedBean.id;
			onUpdate(refreshedBean);
			alert(
				'This inventory item changed elsewhere. The latest values are loaded; review them and retry your changes.'
			);
		} catch (error) {
			console.error('Error refreshing inventory after a concurrency conflict:', error);
			alert(
				'This inventory item changed elsewhere, but its latest values could not be loaded. Please reload and try again.'
			);
		}
	}

	// Parse AI tasting notes
	let aiTastingNotes = $derived((): TastingNotes | null => {
		if (selectedBean.coffee_catalog?.ai_tasting_notes) {
			try {
				const parsed =
					typeof selectedBean.coffee_catalog.ai_tasting_notes === 'string'
						? JSON.parse(selectedBean.coffee_catalog.ai_tasting_notes)
						: selectedBean.coffee_catalog.ai_tasting_notes;

				// Validate structure
				if (
					parsed.body &&
					parsed.flavor &&
					parsed.acidity &&
					parsed.sweetness &&
					parsed.fragrance_aroma
				) {
					return parsed as TastingNotes;
				}
			} catch (error) {
				console.warn('Failed to parse AI tasting notes:', error);
			}
		}
		return null;
	});

	// Parse user cupping notes
	let userTastingNotes = $derived((): TastingNotes | null => {
		// Ensure this derives from selectedBean to trigger updates
		const bean = selectedBean;
		if (bean?.cupping_notes) {
			try {
				const parsed =
					typeof bean.cupping_notes === 'string'
						? JSON.parse(bean.cupping_notes)
						: bean.cupping_notes;

				// Validate structure
				if (
					parsed.body &&
					parsed.flavor &&
					parsed.acidity &&
					parsed.sweetness &&
					parsed.fragrance_aroma
				) {
					return parsed as TastingNotes;
				}
			} catch (error) {
				console.warn('Failed to parse user cupping notes:', error);
			}
		}
		return null;
	});

	// List of fields that are allowed to be edited
	const editableFields = [
		'notes',
		'purchase_date',
		'purchased_qty_lbs',
		'bean_cost',
		'tax_ship_cost',
		'rank',
		'stocked'
	];

	const tabs: Array<{ id: PortfolioPanelTab; label: string }> = [
		{ id: 'overview', label: 'Overview' },
		{ id: 'cupping', label: 'Cupping' },
		{ id: 'roasting', label: 'Roasting' },
		{ id: 'analytics', label: 'Analytics' }
	];

	/**
	 * Navigate to the roast page pre-seeded with this bean.
	 * Uses goto() for client-side navigation (no full page reload).
	 * Falls back to 'Unknown Coffee' with a warning if catalog name is missing.
	 */
	function startNewRoast() {
		const beanName = selectedBean.coffee_catalog?.name;
		if (!beanName) {
			console.warn(
				`[BeanProfileTabs] coffee_catalog.name is missing for bean id=${selectedBean.id}. ` +
					'Using fallback name. The catalog join may have failed.'
			);
		}
		const safeName = beanName || 'Unknown Coffee';
		goto(newRoastHref(selectedBean.id, safeName));
	}

	// Function to handle editing
	function toggleEdit() {
		if (isEditing) {
			// Save changes
			saveChanges();
		} else {
			// Enter edit mode
			editedBean = { ...selectedBean };
			isEditing = true;
		}
	}

	function cancelEdit() {
		editedBean = cloneBeanForEdit(selectedBean);
		isEditing = false;
	}

	// Update editedBean when selectedBean changes
	$effect(() => {
		// Read selectedBean to track it as a dependency
		const bean = selectedBean;
		if (!bean) return;

		// Use untrack for reads/writes to state that shouldn't re-trigger this effect
		untrack(() => {
			// Skip if we're processing an update from this component to avoid cycles
			if (processingUpdate && lastSelectedBeanId === bean.id) {
				return;
			}

			// Update the last processed ID
			lastSelectedBeanId = bean.id;

			// Deep clone to avoid reference issues
			editedBean = cloneBeanForEdit(bean);
		});
	});

	async function saveChanges() {
		if (processingUpdate) return;

		try {
			processingUpdate = true;
			const selectedRecord = selectedBean as unknown as Record<string, unknown>;
			const editedRecord = editedBean as unknown as Record<string, unknown>;
			const dataForAPI = Object.fromEntries(
				editableFields
					.filter((key) => editedRecord[key] !== selectedRecord[key])
					.map((key) => [key, editedRecord[key]])
			);
			if ('purchase_date' in dataForAPI) {
				dataForAPI.purchase_date = prepareDateForAPI(editedBean.purchase_date ?? '');
			}

			if (Object.keys(dataForAPI).length === 0) {
				isEditing = false;
				processingUpdate = false;
				return;
			}

			const response = await fetch(`/api/beans?id=${selectedBean.id}`, {
				method: 'PUT',
				headers: {
					'Content-Type': 'application/json',
					...(selectedBean.last_updated ? { 'If-Match': selectedBean.last_updated } : {})
				},
				body: JSON.stringify(dataForAPI)
			});

			if (response.ok) {
				const updatedBean = (await response.json()) as InventoryWithCatalog;
				isEditing = false;
				onUpdate(mergeInventoryMutationProjection(selectedBean, updatedBean));
				processingUpdate = false;
			} else {
				const data = (await response.json()) as { error?: unknown; code?: unknown };
				if (response.status === 409 && data.code === 'precondition_failed') {
					await refreshSelectedBeanAfterConflict();
				} else {
					alert(`Failed to update bean: ${String(data.error ?? 'Unknown error')}`);
				}
				processingUpdate = false;
			}
		} catch (error) {
			console.error('Error updating bean:', error);
			processingUpdate = false;
		}
	}

	// Function to handle deletion
	async function deleteBean() {
		if (processingUpdate) return;

		if (confirm(INVENTORY_DELETE_CONFIRMATION)) {
			processingUpdate = true;
			try {
				await onDelete(selectedBean.id);
			} catch (error) {
				console.error('Error during bean deletion:', error);
			} finally {
				processingUpdate = false;
			}
		}
	}

	// Handle cupping notes save
	async function handleCuppingSave(notes: TastingNotes, rating: number | null): Promise<boolean> {
		try {
			processingUpdate = true;
			const dataForAPI = {
				cupping_notes: JSON.stringify(notes),
				rank: rating
			};

			const response = await fetch(`/api/beans?id=${selectedBean.id}`, {
				method: 'PUT',
				headers: {
					'Content-Type': 'application/json',
					...(selectedBean.last_updated ? { 'If-Match': selectedBean.last_updated } : {})
				},
				body: JSON.stringify(dataForAPI)
			});

			if (response.ok) {
				const updatedBean = (await response.json()) as InventoryWithCatalog;
				onUpdate(mergeInventoryMutationProjection(selectedBean, updatedBean));
				processingUpdate = false;
				return true;
			} else {
				const data = (await response.json()) as { error?: unknown; code?: unknown };
				if (response.status === 409 && data.code === 'precondition_failed') {
					await refreshSelectedBeanAfterConflict();
				} else {
					alert(`Failed to save cupping notes: ${String(data.error ?? 'Unknown error')}`);
				}
				processingUpdate = false;
				return false;
			}
		} catch (error) {
			console.error('Error saving cupping notes:', error);
			alert('Error saving cupping notes');
			processingUpdate = false;
			return false;
		}
	}

	// Helper function to calculate the percentage for the crescent meter
	function getScorePercentage(score: number, min: number, max: number) {
		if (!score) return 0;
		const normalizedScore = Math.max(min, Math.min(max, score));
		return ((normalizedScore - min) / (max - min)) * 100;
	}

	// Helper function to get the stroke color for the rating crescent meter
	function getRatingStrokeColor(value: number) {
		if (value >= 8) return '#10b981'; // emerald-500
		if (value >= 6) return '#22c55e'; // green-500
		if (value >= 4) return '#eab308'; // yellow-500
		if (value >= 2) return '#f97316'; // orange-500
		return '#ef4444'; // red-500
	}
</script>

<div
	class={embedded
		? 'space-y-5'
		: 'rounded-lg border border-line bg-surface-panel p-4 shadow-md md:p-6'}
>
	<!-- Header with Title and Scores -->
	<div class="mb-6">
		<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
			{#if !embedded}
				<h2 class="text-xl font-bold text-ink">
					{selectedBean.coffee_catalog?.name || selectedBean.name}
				</h2>
			{/if}
			<div>
				{#if selectedBean.rank != null && typeof selectedBean.rank === 'number'}
					<div class="flex items-center justify-center gap-4 sm:justify-end md:gap-6">
						<div class="flex flex-col items-center">
							<div class="relative h-14 w-14 md:h-16 md:w-16">
								<!-- Background arc -->
								<svg class="absolute inset-0" viewBox="0 0 100 100">
									<path
										d="M10,50 A40,40 0 1,1 90,50"
										fill="none"
										stroke="#e5e7eb"
										stroke-width="8"
										stroke-linecap="round"
									/>
									<!-- Foreground arc (dynamic based on rank) -->
									<path
										d="M10,50 A40,40 0 1,1 90,50"
										fill="none"
										stroke={getRatingStrokeColor(selectedBean.rank)}
										stroke-width="8"
										stroke-linecap="round"
										stroke-dasharray="126"
										stroke-dashoffset={126 -
											(126 * getScorePercentage(selectedBean.rank, 0, 10)) / 100}
									/>
								</svg>
								<!-- Rank value in the center -->
								<div class="absolute inset-0 flex items-center justify-center">
									<span class="text-xl font-bold text-chart-gold md:text-2xl">
										{selectedBean.rank % 1 === 0 ? selectedBean.rank : selectedBean.rank.toFixed(1)}
									</span>
								</div>
								<span class="absolute bottom-0 left-0 right-0 text-center text-xs text-ink"
									>RATING</span
								>
							</div>
						</div>
					</div>
				{/if}
			</div>
		</div>

		<!-- Tab navigation: the same pill tabs as the catalog coffee panel. -->
		<div
			class="mt-4 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			role="tablist"
			aria-label="Coffee detail tabs"
		>
			{#each tabs as panelTab}
				<button
					type="button"
					role="tab"
					aria-selected={currentTab === panelTab.id}
					class="shrink-0 rounded-md px-3 py-2 text-sm font-semibold transition-colors {currentTab ===
					panelTab.id
						? 'bg-accent text-ink'
						: 'border border-line text-muted hover:border-accent hover:text-accent'}"
					onclick={() => selectTab(panelTab.id)}
				>
					{panelTab.label}
				</button>
			{/each}
		</div>
	</div>

	<!-- Tab Content -->
	<div class="min-h-[400px]">
		{#if currentTab === 'overview'}
			<OverviewTab
				{selectedBean}
				{isEditing}
				bind:editedBean
				{canManagePortfolio}
				saving={processingUpdate}
				onToggleEdit={toggleEdit}
				onCancelEdit={cancelEdit}
				onDelete={deleteBean}
			/>
			{#if priceHistoryCatalogId}
				<div class="mt-4">
					<PriceHistorySparkline coffeeId={priceHistoryCatalogId} />
				</div>
			{/if}
		{:else if currentTab === 'cupping'}
			<CuppingTab
				{selectedBean}
				aiTastingNotes={aiTastingNotes()}
				userTastingNotes={userTastingNotes()}
				{canManagePortfolio}
				onSave={handleCuppingSave}
			/>
		{:else if currentTab === 'roasting'}
			<RoastingTab
				{selectedBean}
				{role}
				readOnly={sharedView}
				onStartNewRoast={startNewRoast}
				rowMenu={(roast) => [...planNextRoastLink(roast), ...logSaleLink(roast)]}
			/>
		{:else if currentTab === 'analytics'}
			{#key selectedBean.id}
				<AnalyticsTab {selectedBean} {sharedView} {role} />
			{/key}
		{/if}
	</div>

	<!-- Action Buttons (non-overview tabs) -->
	{#if canManagePortfolio && currentTab !== 'overview'}
		<div class="mt-6 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
			<button
				class="min-w-[80px] rounded-md border border-danger px-3 py-1 font-medium text-danger transition-all duration-200 hover:bg-danger hover:text-white focus:outline-none focus:ring-2 focus:ring-danger focus:ring-offset-2"
				onclick={deleteBean}
			>
				Delete
			</button>
		</div>
	{/if}
</div>
