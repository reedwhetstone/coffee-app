<script lang="ts">
	import type { CostReport } from '$lib/server/costReport';
	let { report }: { report: CostReport } = $props();
	const labels = [
		'Calculator visits',
		'First edits',
		'Valid estimates',
		'Catalog clicks after an estimate',
		'Offers opened after an estimate',
		'Example catalog clicks',
		'Offers opened from the example',
		'Visits that opened any offer'
	];
	const channels = ['Direct or no referrer', 'Search', 'Other sites', 'Purveyors', 'Unknown'];
	const messages = {
		disconnected:
			'PostHog reporting is not connected here. Visit counts are unavailable, not zero.',
		unavailable: 'Could not read analytics. Counts are unknown.',
		empty: 'No events returned. Check collection before interpreting this as no demand.',
		stale: 'No events from the last two days shown. Check collection before drawing conclusions.',
		inconsistent: 'Some counts do not add up. Rates are hidden because events may be missing.',

		ready: ''
	};
</script>

<section
	class="rounded-xl bg-surface-panel p-4 text-ink ring-1 ring-line sm:p-6"
	aria-labelledby="discovery"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 class="font-serif text-2xl" id="discovery">Calculator to catalog</h2>
			<p class="mt-1 text-sm text-muted">
				{report.first} to {report.last} UTC
			</p>
		</div>
		{#if 'projectUrl' in report}
			<a class="text-sm font-semibold underline underline-offset-4" href={report.projectUrl}
				>Open PostHog</a
			>
		{/if}
	</div>
	{#if messages[report.status]}<p class="mt-4 rounded-lg bg-surface-canvas p-3 text-sm">
			{messages[report.status]}
		</p>{/if}
	{#if 'totals' in report}
		<dl class="my-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
			{#each labels as label, i}<div>
					<dt class="text-sm text-muted">{label}</dt>
					<dd class="text-2xl font-semibold tabular-nums">{report.totals[i]}</dd>
				</div>{/each}
		</dl>
		{#if report.status === 'ready'}
			<dl class="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
				{#each [['Visits leading to any offer', 7, 0], ['Edits with estimates', 2, 1], ['Estimates leading to offers', 4, 2], ['Example clicks leading to offers', 6, 5]] as [label, n, d]}
					{@const numerator = report.totals[Number(n)]}
					{@const denominator = report.totals[Number(d)]}
					<div>
						<dt class="text-sm text-muted">{label}</dt>
						<dd class="font-semibold">
							{denominator
								? ((numerator / denominator) * 100).toFixed(1) +
									'% (' +
									numerator +
									' of ' +
									denominator +
									')'
								: 'Not enough data'}
						</dd>
					</div>
				{/each}
			</dl>
		{/if}
		{#if report.latest}
			<details class="mt-4 text-sm">
				<summary class="cursor-pointer font-semibold">Traffic sources</summary>
				{#each channels as channel, i}
					<div class="mt-2 flex flex-wrap justify-between gap-1">
						<span>{channel}</span><span class="tabular-nums"
							>{report.bySource[i][0]} visits · {report.bySource[i][2]} estimates · {report
								.bySource[i][7]} opened an offer</span
						>
					</div>
				{/each}
			</details>
		{/if}
		<p class="mt-4 text-xs text-muted">
			{report.daysObserved}/7 days with recorded activity.{report.latest
				? ' Latest start date with events: ' + report.latest + '.'
				: ''}
		</p>
	{/if}
	{#if report.status !== 'disconnected'}
		<p class="mt-4 text-xs text-muted">
			Checked {report.checked.slice(0, 16).replace('T', ' ')} UTC
		</p>
	{/if}
	<details class="mt-4 text-sm text-muted">
		<summary class="cursor-pointer font-semibold">How visits are counted</summary>
		<p class="mt-2 leading-relaxed">
			We count opted-in visits by start date, not unique people. Each step counts once, in order,
			within 30 minutes in one tab. Example counts cover people who browse before changing anything.
			Someone can browse the example and later edit it, so example and estimate offers can overlap;
			the any-offer count includes each visit once. Reloading starts a new visit. We exclude admins
			and detected automation. Blocked or delayed events can reduce counts.
		</p>
	</details>
</section>
