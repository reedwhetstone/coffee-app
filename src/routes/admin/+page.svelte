<script lang="ts">
	import CostReport from './CostReport.svelte';
	import BillingEntitlementMonitor from '$lib/components/BillingEntitlementMonitor.svelte';
	import type { PageData } from './$types';

	let { data } = $props<{ data: PageData }>();
</script>

<svelte:head>
	<title>Admin Dashboard - Purveyors</title>
	<meta
		name="description"
		content="Administrative dashboard for managing billing entitlements, roles, and system monitoring"
	/>
</svelte:head>

<div class="mx-auto max-w-6xl space-y-5 pb-16 md:space-y-6">
	<h1 class="sr-only font-serif text-3xl text-ink md:not-sr-only">Admin Dashboard</h1>
	<CostReport report={data.costReport} />
	<section
		class="rounded-xl bg-surface-panel p-4 text-ink ring-1 ring-line sm:p-6"
		aria-label="Billing"
	>
		<BillingEntitlementMonitor />
	</section>
</div>
