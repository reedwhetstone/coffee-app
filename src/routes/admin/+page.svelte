<script lang="ts">
	import CostReport from './CostReport.svelte';
	import BillingEntitlementMonitor from '$lib/components/BillingEntitlementMonitor.svelte';
	import type { PageData } from './$types';

	let { data } = $props<{ data: PageData }>();

	// Admin dashboard stats - can be enhanced later
	let adminStats = $derived({
		userRole: data.auth.role,
		userEmail: data.auth.user?.email || 'Unknown',
		dashboardTitle: 'Admin Dashboard'
	});
</script>

<svelte:head>
	<title>Admin Dashboard - Purveyors</title>
	<meta
		name="description"
		content="Administrative dashboard for managing billing entitlements, roles, and system monitoring"
	/>
</svelte:head>

<div class="min-h-screen bg-background-primary-light">
	<!-- Admin Dashboard Header -->
	<div class="border-b border-border-light bg-background-secondary-light px-6 py-4">
		<div class="flex items-center justify-between">
			<div>
				<h1 class="text-2xl font-bold text-text-primary-light">Admin Dashboard</h1>
				<p class="text-sm text-text-secondary-light">System administration and monitoring</p>
			</div>
			<div class="flex items-center space-x-4">
				<div class="text-right">
					<p class="text-sm font-medium text-text-primary-light">
						{adminStats.userEmail}
					</p>
					<p class="text-xs capitalize text-text-secondary-light">
						{adminStats.userRole} Role
					</p>
				</div>
				<div
					class="flex h-8 w-8 items-center justify-center rounded-full bg-background-tertiary-light"
				>
					<span class="text-sm font-medium text-white">
						{adminStats.userEmail.charAt(0).toUpperCase()}
					</span>
				</div>
			</div>
		</div>
	</div>

	<!-- Admin Dashboard Content -->
	<div class="px-6 py-6">
		<CostReport report={data.costReport} />
		<!-- Main Admin Content -->
		<div class="mt-8 space-y-8">
			<!-- Billing entitlement monitor section -->
			<div class="rounded-lg bg-background-secondary-light ring-1 ring-border-light">
				<div class="border-b border-border-light px-6 py-4">
					<h2 class="text-xl font-semibold text-text-primary-light">
						Billing Entitlement Management
					</h2>
					<p class="text-sm text-text-secondary-light">
						Review Parchment's bounded canonical report and request upstream recomputation
					</p>
				</div>
				<div class="p-6">
					<BillingEntitlementMonitor />
				</div>
			</div>
		</div>
	</div>
</div>
