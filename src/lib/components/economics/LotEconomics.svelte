<script lang="ts">
	import { decimal, estimateRoastedCost, usd } from '$lib/utils/roastedCost';
	import { getPriceAtQuantity, type PriceTier, formatPricePerLb } from '$lib/utils/pricing';
	import BagMargin from './BagMargin.svelte';

	type Source =
		| { kind: 'catalog'; tiers: PriceTier[] | null; listed: number | null; stocked: boolean | null }
		| {
				kind: 'inventory';
				weight: number;
				cost: number;
				charges: number | null;
				measured: number | null;
				count: number;
				profiles: number;
		  };
	let { source } = $props<{ source: Source }>();
	let quantity = $state<string | null>(null);
	let loss = $state<string | null>(null);
	let freight = $state('');
	const minimum = $derived(source.kind === 'catalog' ? source.tiers?.[0]?.min_lbs : undefined);
	const pounds = $derived(
		source.kind === 'inventory' ? String(source.weight) : (quantity ?? String(minimum ?? 1))
	);
	const enteredLoss = $derived(
		loss ?? String(source.kind === 'inventory' && source.measured !== null ? source.measured : 15)
	);
	const rate = $derived(
		source.kind === 'catalog'
			? source.tiers
				? getPriceAtQuantity(source.tiers, decimal(pounds))
				: source.listed
			: null
	);
	const estimate = $derived(
		estimateRoastedCost({
			basis: source.kind === 'catalog' ? 'pound' : 'lot',
			weight: pounds,
			price: source.kind === 'inventory' ? String(source.cost) : rate === null ? '' : String(rate),
			freight: source.kind === 'inventory' ? String(source.charges ?? '') : freight,
			loss: enteredLoss
		})
	);
	const result = $derived(estimate.result);
	const exclusion = $derived(
		result?.freight === null
			? source.kind === 'inventory'
				? 'Before unrecorded tax and shipping.'
				: 'Before shipping.'
			: ''
	);
	const controls =
		'mt-1 w-full rounded-md border border-line bg-surface-canvas px-3 py-2 text-base tabular-nums text-ink';
</script>

<section aria-label="Roasted cost" class="space-y-4 text-ink">
	<div class="space-y-3 rounded-xl border border-line bg-surface-panel p-4 sm:p-5">
		<h3 class="font-serif text-xl">Roasted cost</h3>
		{#if source.kind === 'catalog'}
			<p class="text-sm text-muted">
				{source.tiers
					? 'The unit price follows this supplier’s quantity breaks.'
					: 'Estimate based on the listed price. Confirm quantity and availability with the supplier.'}
				{#if source.stocked !== true}<strong
						>{source.stocked === false ? 'Out of stock.' : 'Stock unconfirmed.'} Reference prices only.</strong
					>{/if}
			</p>
		{:else}
			<p class="text-sm text-muted">
				Based on the original {source.weight} lb purchase, not today’s catalog price.
				{#if source.measured !== null}Recorded loss: {source.measured.toFixed(2)}% across {source.count}
					of {source.profiles} roasts, weighted by green input.
				{:else}No usable paired roast weights. Starting with an example 15% loss.{/if}
			</p>
		{/if}
		<div class="grid gap-3 sm:grid-cols-3">
			{#if source.kind === 'catalog'}
				<label class="text-sm font-medium"
					>Order weight (lb)
					<input
						type="text"
						inputmode="decimal"
						autocomplete="off"
						class={controls}
						value={pounds}
						oninput={(e) => (quantity = e.currentTarget.value)}
						aria-invalid={!!estimate.errors.weight || rate === null}
					/>
				</label>
				<label class="text-sm font-medium"
					>Shipping ($)
					<input
						type="text"
						inputmode="decimal"
						autocomplete="off"
						class={controls}
						placeholder="Unknown"
						bind:value={freight}
						aria-invalid={!!estimate.errors.freight}
					/>
				</label>
			{/if}
			<label class="text-sm font-medium"
				>Roast loss (%)
				<input
					type="text"
					inputmode="decimal"
					autocomplete="off"
					class={controls}
					value={loss ??
						(source.kind === 'inventory' && source.measured !== null
							? String(Number(source.measured.toFixed(2)))
							: '15')}
					oninput={(e) => (loss = e.currentTarget.value)}
					aria-invalid={!!estimate.errors.loss}
				/>
			</label>
			{#if source.kind === 'inventory' && loss !== null}
				<button
					type="button"
					onclick={() => (loss = null)}
					class="text-sm underline underline-offset-4"
					>{source.measured === null ? 'Use example loss' : 'Use recorded loss'}</button
				>
			{/if}
		</div>
		<div aria-live="polite">
			{#if result}
				<dl class="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
					<div>
						<dt class="text-muted">
							{source.kind === 'inventory' ? 'Green cost' : 'Green price'}
						</dt>
						<dd class="break-words font-semibold">
							{formatPricePerLb(
								source.kind === 'inventory' ? result.total / source.weight : (rate ?? 0)
							)}
						</dd>
					</div>
					<div>
						<dt class="text-muted">Est. roasted yield</dt>
						<dd class="break-words font-semibold">
							{result.roasted.toLocaleString('en-US', { maximumSignificantDigits: 5 })} lb
						</dd>
					</div>
					<div>
						<dt class="text-muted">Coffee / roasted lb</dt>
						<dd class="break-words text-xl font-semibold">{usd(result.perLb)}</dd>
					</div>
				</dl>
				<p class="mt-2 text-sm text-muted">
					{usd(result.total)} for the lot. {exclusion} The coffee cost per roasted pound carries into
					the bag calculation below.
				</p>
			{:else}
				<p class="text-sm text-danger">
					{estimate.errors.weight ??
						estimate.errors.loss ??
						estimate.errors.freight ??
						(minimum
							? 'Minimum order: ' + minimum + ' lb.'
							: 'Price unavailable for this quantity.')}
				</p>
			{/if}
		</div>
	</div>
	<BagMargin perLb={result?.perLb ?? null} {exclusion} />
</section>
