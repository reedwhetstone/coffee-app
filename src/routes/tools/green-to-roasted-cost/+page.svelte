<script lang="ts">
	import BagMargin from '$lib/components/economics/BagMargin.svelte';
	import {
		usd as dollars,
		estimateRoastedCost,
		type RoastQuote,
		type QuoteBasis
	} from '$lib/utils/roastedCost';
	import { browse, edited } from '$lib/analytics/costJourney';
	import { onMount, tick } from 'svelte';
	const example: RoastQuote = {
		weight: '10',
		price: '6',
		freight: '8',
		loss: '15',
		basis: 'pound'
	};
	let quote = $state({ ...example });
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	const estimate = $derived(estimateRoastedCost(quote));
	const result = $derived(estimate.result);
	async function quoteEdited() {
		await tick();
		edited(!!result);
	}

	const weight = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
	function changeBasis(basis: QuoteBasis) {
		if (quote.basis === basis) return;
		// Do not silently reinterpret a per-pound number as a lot quote.
		quote.basis = basis;
		quote.price = '';
		void quoteEdited();
	}
</script>

{#snippet field(
	key: Exclude<keyof RoastQuote, 'basis'>,
	label: string,
	unit: string,
	placeholder = ''
)}
	{@const error = estimate.errors[key]}
	<div class="min-w-0">
		<label for={key} class="block text-sm font-medium text-ink">{label}</label>
		<div
			class="mt-1.5 flex items-center rounded-lg border border-line bg-surface-canvas px-3 focus-within:ring-2 focus-within:ring-organic-rust"
		>
			<input
				id={key}
				type="text"
				inputmode="decimal"
				autocomplete="off"
				{placeholder}
				bind:value={quote[key]}
				oninput={quoteEdited}
				aria-invalid={!!error}
				aria-describedby={error ? key + '-error' : key + '-unit'}
				class="min-w-0 flex-1 border-0 bg-transparent px-0 py-3 text-base tabular-nums text-ink outline-none focus:ring-0"
			/>
			<span id={key + '-unit'} class="ml-1 text-sm text-muted">{unit}</span>
		</div>
		{#if error}<p id={key + '-error'} class="mt-1 text-sm font-medium text-ink">{error}</p>{/if}
	</div>
{/snippet}

<div class="mx-auto max-w-5xl pb-12 pt-2 text-ink sm:pt-8">
	<header class="mb-6 sm:mb-9">
		<h1 class="font-serif text-3xl font-medium leading-tight tracking-tight sm:text-5xl">
			Green to roasted coffee cost calculator
		</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-muted">
			What does a pound cost after roasting? Enter a supplier quote and your expected weight loss to
			find out.
		</p>
	</header>
	<div class="grid items-stretch gap-4 lg:grid-cols-[1.15fr_1fr] lg:gap-6">
		<section
			aria-labelledby="quote-heading"
			class="rounded-2xl border border-line bg-surface-panel p-5 sm:p-7"
		>
			<div class="flex items-center justify-between gap-3">
				<h2 id="quote-heading" class="font-serif text-2xl">Green coffee</h2>
				<button
					type="button"
					class="py-2 text-sm font-medium underline underline-offset-4"
					disabled={!ready}
					onclick={() => (quote = { ...example })}>Reset example</button
				>
			</div>
			<fieldset class="mt-4 min-w-0" disabled={!ready}>
				<legend class="text-sm font-medium">Price quoted by</legend>
				<div
					class="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-canvas p-1"
				>
					{#each ['pound', 'lot'] as const as basis}
						<label
							class="relative cursor-pointer rounded-md px-2 py-2 text-center text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-organic-rust {quote.basis ===
							basis
								? 'bg-ink text-on-dark'
								: 'text-muted'}"
						>
							<input
								class="sr-only"
								type="radio"
								name="basis"
								value={basis}
								checked={quote.basis === basis}
								onchange={() => changeBasis(basis)}
							/>
							{basis === 'pound' ? 'Per pound' : 'Whole lot'}
						</label>
					{/each}
				</div>
				<div class="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-5">
					{@render field('weight', 'Green weight', 'lb')}
					{@render field('price', quote.basis === 'pound' ? 'Price per lb' : 'Lot price', 'USD')}
					{@render field('freight', 'Total shipping', 'USD', 'Unknown')}
					{@render field('loss', 'Roast loss', '%')}
				</div>
			</fieldset>
			<p class="mt-4 text-sm leading-relaxed text-muted">
				Leave shipping blank for an estimate before freight. Enter 0 if shipping is free or
				included.
			</p>
			<p class="mt-2 text-sm text-muted">Your numbers stay in this tab.</p>
			<noscript>Enable JavaScript to edit the example.</noscript>
		</section>

		<section
			aria-label="Cost estimate"
			class="flex min-w-0 flex-col rounded-2xl bg-ink p-5 text-on-dark sm:p-7"
		>
			<div aria-live="polite" aria-atomic="true" class="flex-1 tabular-nums">
				<h2 class="text-sm font-semibold text-accent">Coffee cost per roasted pound</h2>
				{#if result}
					<p class="mt-2 break-words font-serif text-5xl tracking-tight sm:text-6xl">
						{dollars(result.perLb)}
					</p>
					<p class="mt-2 text-sm">
						{result.freight === null ? 'Before shipping' : 'Shipping included'}
					</p>
					<dl class="mt-6 space-y-2 border-t border-on-dark/20 pt-5 text-sm">
						<div class="flex justify-between gap-3">
							<dt>Green coffee</dt>
							<dd class="break-all">{dollars(result.coffee)}</dd>
						</div>
						<div class="flex justify-between gap-3">
							<dt>Shipping</dt>
							<dd class="break-all">
								{result.freight === null ? 'Unknown' : dollars(result.freight)}
							</dd>
						</div>
						<div class="flex justify-between gap-3 font-semibold">
							<dt>{result.freight === null ? 'Subtotal' : 'Total cost'}</dt>
							<dd class="break-all">{dollars(result.total)}</dd>
						</div>
						<div class="flex justify-between gap-3 pt-3">
							<dt>Roasted yield</dt>
							<dd class="break-all">
								{result.roasted < 0.0005 ? '<0.001' : weight.format(result.roasted)} lb
							</dd>
						</div>
					</dl>
					<div class="mt-2 h-2 overflow-hidden rounded-full bg-on-dark/20" aria-hidden="true">
						<div class="h-full bg-accent" style:width={100 - result.loss + '%'}></div>
					</div>
				{:else}
					<p class="mt-5">Check the highlighted fields to see your estimate.</p>
				{/if}
			</div>
			<p class="mt-5 text-sm leading-relaxed text-on-dark/80">
				This is the coffee cost used below. Add labor, energy and packaging in the next step.
			</p>
		</section>
	</div>

	<div class="mt-6">
		<BagMargin
			onEdit={edited}
			perLb={result?.perLb ?? null}
			exclusion={result?.freight === null ? 'Before shipping.' : ''}
		/>
	</div>
	<section
		class="mt-6 flex flex-col justify-between gap-4 rounded-xl border border-line px-5 py-5 sm:flex-row sm:items-center sm:px-7"
	>
		<div>
			<h2 class="font-serif text-xl">Compare green coffee prices</h2>
			<p class="mt-1 text-sm text-muted">
				Check the supplier’s minimum order and price at your quantity.
			</p>
		</div>
		<a
			href="/catalog"
			onclick={browse}
			class="shrink-0 rounded-lg bg-accent px-5 py-3 text-center text-sm font-semibold text-ink"
			>Browse live offers <span aria-hidden="true">→</span></a
		>
	</section>
	<section class="mt-9 max-w-3xl">
		<h2 class="font-serif text-2xl">How to calculate roasted coffee cost</h2>
		<p class="mt-3 leading-7 text-muted">
			Divide the cost of the green coffee plus shipping by the weight left after roasting. For
			example, 10 lb at $6 per pound costs $60. Add $8 for shipping and the total is $68. At 15%
			weight loss, you have 8.5 lb of roasted coffee. That works out to <strong class="text-ink"
				>$8.00 per roasted pound</strong
			>.
		</p>
		<p class="mt-3 leading-7 text-muted">
			To find your own loss percentage, subtract the roasted weight from the green weight, divide by
			the green weight and multiply by 100. Use the same units for both weights.
		</p>
	</section>
</div>
