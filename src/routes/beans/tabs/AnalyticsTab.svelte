<script lang="ts">
	import type { InventoryWithCatalog } from '$lib/types/component.types';
	import { checkRole, type UserRole } from '$lib/types/auth.types';
	import LotEconomics from '$lib/components/economics/LotEconomics.svelte';
	import { usd, weightedLoss } from '$lib/utils/roastedCost';
	import { getDisplayPrice, getPriceAtQuantity, parsePriceTiers } from '$lib/utils/pricing';

	let {
		selectedBean,
		sharedView = false,
		role
	} = $props<{ selectedBean: InventoryWithCatalog; sharedView?: boolean; role?: UserRole }>();
	const weight = $derived(selectedBean.purchased_qty_lbs);
	const cost = $derived(selectedBean.bean_cost);
	const charges = $derived(selectedBean.tax_ship_cost);
	const total = $derived(
		cost !== null &&
			Number.isFinite(cost) &&
			cost >= 0 &&
			(charges == null || (Number.isFinite(charges) && charges >= 0))
			? cost + (charges ?? 0)
			: null
	);
	const green = $derived(total !== null && weight && weight > 0 ? total / weight : null);
	const profiles: Parameters<typeof weightedLoss>[0] = $derived(selectedBean.roast_profiles ?? []);
	const hasHistory = $derived(!sharedView && checkRole(role, 'member'));
	const loss = $derived(weightedLoss(profiles));
	const used = $derived(
		hasHistory && profiles.every((p) => p.oz_in !== null && Number.isFinite(p.oz_in) && p.oz_in > 0)
			? profiles.reduce((sum, p) => sum + (p.oz_in ?? 0), 0) / 16
			: null
	);
	const remaining = $derived(
		weight && weight > 0 && used !== null && used <= weight ? weight - used : null
	);
	const market = $derived.by(() => {
		const coffee = selectedBean.coffee_catalog;
		if (!coffee || coffee.stocked !== true || !weight || weight <= 0) return null;
		const tiers = parsePriceTiers(coffee.price_tiers);
		return tiers ? getPriceAtQuantity(tiers, weight) : getDisplayPrice(coffee);
	});
	const metrics = $derived([
		['Green cost / lb', green === null ? 'Unavailable' : usd(green)],
		['Total investment', total === null ? 'Unavailable' : usd(total)],
		[
			'Remaining value',
			remaining !== null && green !== null ? usd(remaining * green) : 'Unavailable'
		],
		[
			'Utilization',
			remaining !== null && weight && used !== null
				? ((used / weight) * 100).toFixed(1) + '%'
				: 'Unavailable'
		]
	]);
</script>

<div class="space-y-5">
	<h3 class="text-lg font-semibold text-ink">Coffee Analytics</h3>
	<dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		{#each metrics as [label, value]}
			<div class="rounded-lg bg-surface-panel p-4 ring-1 ring-line">
				<dt class="text-sm font-medium text-muted">{label}</dt>
				<dd class="break-words text-xl font-semibold tabular-nums text-ink">{value}</dd>
			</div>
		{/each}
	</dl>
	<p class="text-sm text-muted">
		{charges == null
			? 'Costs exclude unrecorded tax and shipping.'
			: 'Costs include recorded tax and shipping.'}
		{#if used !== null && weight && used > weight}Recorded roast inputs exceed the purchase weight.
			Check the roast log.
		{:else if hasHistory && used === null}Some roast input weights are missing or invalid.{/if}
	</p>
	{#if !sharedView}
		{#if green !== null && weight && cost !== null}
			<LotEconomics
				source={{
					kind: 'inventory',
					weight,
					cost,
					charges: charges ?? null,
					measured: hasHistory ? loss.percent : null,
					count: loss.count,
					profiles: profiles.length
				}}
			/>
		{:else}
			<p class="rounded-lg border border-line p-4 text-sm text-ink">
				Record a purchase weight and coffee cost to estimate roasted costs and margins.
			</p>
		{/if}
	{/if}
	{#if market !== null && market > 0 && cost !== null && cost >= 0 && weight && weight > 0}
		{@const difference = market - cost / weight}
		<div class="space-y-2 rounded-lg border border-line p-4 text-sm text-ink">
			<h4 class="font-semibold">Market comparison</h4>
			<p>
				Green coffee only, before tax and shipping: {usd(cost / weight)}/lb paid versus {usd(
					market
				)}/lb listed.
			</p>
			<p>
				{Math.abs(difference) < 0.005
					? 'Same price per pound.'
					: `The listing is ${usd(Math.abs(difference))}/lb ${difference > 0 ? 'above' : 'below'} your purchase price.`}
			</p>
		</div>
	{/if}
</div>
