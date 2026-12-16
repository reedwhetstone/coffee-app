<script lang="ts">
	import { estimateBag, usd, type BagScenario } from '$lib/utils/roastedCost';
	let { perLb, exclusion = '' } = $props<{ perLb: number | null; exclusion?: string }>();
	const assumptions: BagScenario = {
		ounces: '12',
		sale: '18',
		roasting: '0',
		packaging: '0',
		target: '50'
	};
	let scenario = $state({ ...assumptions });
	const estimate = $derived(estimateBag(perLb ?? NaN, scenario));
	const result = $derived(estimate.result);
	const fields = [
		['ounces', 'Bag size (oz)'],
		['sale', 'Sell price / bag ($)'],
		['roasting', 'Roast cost / lb out ($)'],
		['packaging', 'Packaging / bag ($)'],
		['target', 'Target margin (%)']
	] as const;
</script>

<section
	aria-label="Bag margin scenario"
	class="space-y-4 rounded-xl border border-line bg-surface-panel p-4 text-ink sm:p-5"
>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h3 class="font-serif text-xl">Bag margin scenario</h3>
		<button
			type="button"
			class="text-sm underline underline-offset-4"
			onclick={() => (scenario = { ...assumptions })}>Reset assumptions</button
		>
	</div>
	<p class="text-sm text-muted">
		Try a selling price and include labor and energy in your roasting cost. These example
		assumptions don’t change your records.
	</p>
	<div class="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr))]">
		{#each fields as [key, label]}
			<label class="flex min-w-0 flex-col gap-1 text-sm font-medium"
				>{label}
				<input
					type="text"
					inputmode="decimal"
					autocomplete="off"
					aria-label={label}
					aria-invalid={!!estimate.errors[key]}
					bind:value={scenario[key]}
					class="mt-auto w-full rounded-md border border-line bg-surface-canvas px-3 py-2 text-base tabular-nums text-ink"
				/>
				{#if estimate.errors[key]}<span class="text-sm text-danger">{estimate.errors[key]}</span
					>{/if}
			</label>
		{/each}
	</div>
	<div aria-live="polite" aria-atomic="true">
		{#if result}
			<dl class="grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm sm:grid-cols-4">
				{#each [['Cost / bag', usd(result.cost)], ['Contribution / bag', usd(result.contribution)], ['Est. margin', result.margin.toFixed(1) + '%'], ['Target price', usd(result.required)]] as [label, amount]}
					<div>
						<dt class="text-muted">{label}</dt>
						<dd
							class="break-words text-xl font-semibold tabular-nums {result.contribution < 0 &&
							(label === 'Contribution / bag' || label === 'Est. margin')
								? 'text-danger'
								: ''}"
						>
							{amount}
						</dd>
					</div>
				{/each}
			</dl>
			{#if exclusion}<p class="mt-2 text-sm font-semibold">{exclusion}</p>{/if}
		{:else}
			<p class="text-sm">Check the inputs above to see projected margins.</p>
		{/if}
	</div>
	<p class="text-xs leading-relaxed text-muted">
		Margin is the share of the selling price left after the costs shown, before overhead, fees and
		other expenses. Target price is the minimum per bag for your chosen margin.
	</p>
</section>
