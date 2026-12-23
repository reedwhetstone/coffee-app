<script lang="ts">
	import { estimateBag, usd, type BagScenario } from '$lib/utils/roastedCost';
	import { tick } from 'svelte';
	let {
		perLb,
		exclusion = '',
		onEdit
	} = $props<{ perLb: number | null; exclusion?: string; onEdit?: (valid: boolean) => void }>();
	const assumptions: BagScenario = {
		ounces: '12',
		sale: '18',
		roasting: '0',
		packaging: '0',
		target: '50'
	};
	let scenario = $state({ ...assumptions });
	const estimate = $derived(estimateBag(perLb, scenario));
	const bag = $derived(estimate.breakdown);
	const result = $derived(estimate.result);
</script>

{#snippet field(key: keyof BagScenario, label: string)}
	<label class="flex min-w-0 flex-col gap-1 text-sm font-medium">
		{label}
		<input
			type="text"
			inputmode="decimal"
			autocomplete="off"
			aria-label={label}
			aria-invalid={!!estimate.errors[key]}
			bind:value={scenario[key]}
			oninput={async () => {
				await tick();
				onEdit?.(!!result);
			}}
			class="mt-auto w-full rounded-md border border-line bg-surface-canvas px-3 py-2 text-base tabular-nums text-ink"
		/>
		{#if estimate.errors[key]}<span class="text-sm text-danger">{estimate.errors[key]}</span>{/if}
	</label>
{/snippet}

<section
	aria-label="Bag margin scenario"
	class="space-y-4 rounded-xl border border-line bg-surface-panel p-4 text-ink sm:p-5"
>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h3 class="font-serif text-xl">From roasted pounds to bags</h3>
		<button
			type="button"
			class="text-sm underline underline-offset-4"
			onclick={() => (scenario = { ...assumptions })}>Reset bag inputs</button
		>
	</div>
	<div class="rounded-lg border border-line bg-surface-canvas px-4 py-3 text-sm" aria-live="polite">
		{#if perLb !== null}
			<p>Coffee cost from above</p>
			<p class="text-lg font-semibold tabular-nums">{usd(perLb)} per roasted lb</p>
			{#if exclusion}<p class="font-medium">{exclusion}</p>{/if}
		{:else}
			<p>Complete the coffee cost above to calculate a bag price.</p>
		{/if}
	</div>
	<p class="text-sm text-muted">
		Roasting adds labor and energy per roasted pound. Don’t include the coffee again. Enter $0 to
		leave these costs out.
	</p>
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
		{@render field('ounces', 'Bag size (oz)')}
		{@render field('roasting', 'Roasting / lb ($)')}
		{@render field('packaging', 'Packaging / bag ($)')}
	</div>
	<div aria-live="polite" aria-atomic="true">
		{#if bag && perLb !== null}
			<h4 class="mb-2 font-semibold">Cost of one {bag.ounces} oz bag</h4>
			<dl class="space-y-2 text-sm tabular-nums">
				<div class="flex justify-between gap-2">
					<dt>
						Coffee <span class="text-muted"
							>({usd(perLb)} × {Number(bag.pounds.toPrecision(7))} lb)</span
						>
					</dt>
					<dd>{usd(bag.coffee)}</dd>
				</div>
				<div class="flex justify-between gap-2">
					<dt>Labor and energy</dt>
					<dd>{usd(bag.laborAndEnergy)}</dd>
				</div>
				<div class="flex justify-between gap-2">
					<dt>Packaging</dt>
					<dd>{usd(bag.packaging)}</dd>
				</div>
				<div class="flex justify-between gap-2 border-t border-line pt-2 text-base font-semibold">
					<dt>Total cost per bag</dt>
					<dd>{usd(bag.cost)}</dd>
				</div>
			</dl>
		{/if}
	</div>
	<div class="space-y-3 border-t border-line pt-4">
		<h4 class="font-serif text-xl">Selling price and margin</h4>
		<div class="grid grid-cols-2 gap-3">
			{@render field('sale', 'Sell price / bag ($)')}
			{@render field('target', 'Target margin (%)')}
		</div>
		<div aria-live="polite" aria-atomic="true">
			{#if result}
				<p class="text-sm tabular-nums">
					{usd(result.sale)} selling price − {usd(result.cost)} cost per bag
				</p>
				<dl class="mt-2 grid grid-cols-2 gap-3 text-sm">
					<div>
						<dt>Contribution / bag</dt>
						<dd
							class="break-words text-xl font-semibold tabular-nums"
							class:text-danger={result.contribution < 0}
						>
							{usd(result.contribution)}
						</dd>
					</div>
					<div>
						<dt>Estimated margin</dt>
						<dd
							class="break-words text-xl font-semibold tabular-nums"
							class:text-danger={result.contribution < 0}
						>
							{result.margin.toFixed(1)}%
						</dd>
					</div>
				</dl>
				<p class="mt-3 text-sm">
					For a {result.target}% margin, charge at least
					<strong>{usd(result.required)} per bag</strong>.
				</p>
			{:else}
				<p class="text-sm">Check the inputs above to see projected margins.</p>
			{/if}
		</div>
		<p class="text-xs leading-relaxed text-muted">
			Contribution is what’s left before overhead, fees and other expenses. Margin is that amount
			divided by the selling price. These estimates don’t change your records.
		</p>
	</div>
</section>
