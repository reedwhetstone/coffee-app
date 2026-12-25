<script lang="ts">
	import CoffeeCard from '$lib/components/CoffeeCard.svelte';
	import type { CoffeeCatalog } from '$lib/types/component.types';

	let { coffee } = $props<{
		coffee: CoffeeCatalog;
	}>();
</script>

<CoffeeCard {coffee}>
	{#snippet detailContent()}
		<section aria-label="Portfolio detail">
			<h3>Portfolio roast history</h3>
			<p>Inventory, cupping, roasting, and analytics stay inside the canonical panel.</p>
		</section>
	{/snippet}
</CoffeeCard>
