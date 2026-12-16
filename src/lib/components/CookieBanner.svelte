<script lang="ts">
	import { chooseAnalytics } from '$lib/stores/cookieConsent';
</script>

<div
	class="fixed bottom-0 left-0 right-0 z-50 transform transition-transform duration-300 ease-out"
	role="dialog"
	aria-labelledby="cookie-banner-title"
	aria-describedby="cookie-banner-description"
>
	<div class="mx-auto max-w-7xl px-4 pb-4 sm:px-6 lg:px-8">
		<div class="rounded-lg bg-surface-panel p-4 shadow-lg ring-1 ring-line sm:p-6">
			<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex-1">
					<h3 id="cookie-banner-title" class="text-sm font-semibold text-ink sm:text-base">
						Allow optional analytics?
					</h3>
					<p id="cookie-banner-description" class="mt-1 text-xs text-muted sm:text-sm">
						We use essential cookies for sign-in. With your permission, Vercel measures site usage
						and speed, and PostHog measures whether calculator visits lead to coffee offers.
						<a href="/privacy#analytics" class="font-medium text-ink underline">Privacy settings</a>
					</p>
				</div>
				<div class="flex flex-wrap gap-2 sm:flex-nowrap">
					<button
						type="button"
						onclick={() => chooseAnalytics('declined')}
						class="whitespace-nowrap rounded-md border border-line px-4 py-2 text-sm font-medium text-ink"
						>Essential only</button
					>
					<button
						type="button"
						onclick={() => chooseAnalytics('allowed')}
						class="whitespace-nowrap rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink"
						>Allow analytics</button
					>
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	/* Ensure the banner slides up from bottom */
	.fixed.bottom-0 {
		animation: slideUp 0.3s ease-out;
	}

	@keyframes slideUp {
		from {
			transform: translateY(100%);
		}
		to {
			transform: translateY(0);
		}
	}
</style>
