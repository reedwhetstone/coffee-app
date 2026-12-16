<script lang="ts">
	import { analyticsChoice, chooseAnalytics } from '$lib/stores/cookieConsent';
	import { onMount } from 'svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let failed = $state(false);
</script>

<div class="mx-auto max-w-4xl px-6 py-16 sm:py-24 lg:px-8">
	<div class="prose prose-lg max-w-none">
		<h1 class="mb-8 text-3xl font-bold text-ink">Privacy Policy</h1>

		<p class="mb-8 text-sm text-muted">Last updated: December 16, 2026</p>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">1. Introduction</h2>
			<p class="mb-4 text-muted">
				Welcome to Purveyors ("we," "our," or "us"). This Privacy Policy explains how we collect,
				use, disclose, and safeguard your information when you use our coffee tracking and roasting
				platform.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">2. Information We Collect</h2>

			<h3 class="mb-3 text-lg font-medium text-ink">2.1 Information You Provide</h3>
			<ul class="mb-4 list-disc space-y-2 pl-6 text-muted">
				<li>Account information (email address, profile data from Google OAuth)</li>
				<li>Coffee inventory and roasting data</li>
				<li>Tasting notes and cupping scores</li>
				<li>Purchase and sales information</li>
				<li>Communication preferences</li>
			</ul>

			<h3 class="mb-3 text-lg font-medium text-ink">2.2 Automatically Collected Information</h3>
			<ul class="mb-4 list-disc space-y-2 pl-6 text-muted">
				<li>Usage and performance analytics, if you opt in</li>
				<li>Device information and browser type</li>
				<li>IP address and location data</li>
				<li>Cookies and similar tracking technologies</li>
			</ul>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">3. How We Use Your Information</h2>
			<p class="mb-4 text-muted">We use collected information to:</p>
			<ul class="mb-4 list-disc space-y-2 pl-6 text-muted">
				<li>Provide and maintain our coffee tracking platform</li>
				<li>Process authentication through Google OAuth</li>
				<li>Generate AI-powered coffee recommendations using OpenAI embeddings</li>
				<li>Process subscription payments through Stripe</li>
				<li>Improve our services and develop new features</li>
				<li>Send important service updates and notifications</li>
				<li>Comply with legal obligations</li>
			</ul>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">4. Information Sharing and Disclosure</h2>
			<p class="mb-4 text-muted">We may share your information with:</p>

			<h3 class="mb-3 text-lg font-medium text-ink">4.1 Service Providers</h3>
			<ul class="mb-4 list-disc space-y-2 pl-6 text-muted">
				<li><strong>Supabase:</strong> Database hosting and authentication services</li>
				<li><strong>Google:</strong> OAuth authentication services</li>
				<li><strong>OpenAI:</strong> AI-powered semantic search and recommendations</li>
				<li><strong>Stripe:</strong> Payment processing for subscriptions</li>
				<li><strong>PostHog:</strong> Optional calculator and catalog analytics</li>
				<li><strong>Vercel:</strong> Application hosting and deployment</li>
			</ul>

			<h3 class="mb-3 text-lg font-medium text-ink">4.2 Legal Requirements</h3>
			<p class="mb-4 text-muted">
				We may disclose your information when required by law, court order, or to protect our
				rights, property, or safety.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">5. Data Security</h2>
			<p class="mb-4 text-muted">
				We implement appropriate technical and organizational security measures to protect your
				personal information against unauthorized access, alteration, disclosure, or destruction.
				This includes:
			</p>
			<ul class="mb-4 list-disc space-y-2 pl-6 text-muted">
				<li>SSL/TLS encryption for data transmission</li>
				<li>Secure authentication via Google OAuth</li>
				<li>Role-based access controls</li>
				<li>Regular security monitoring and updates</li>
			</ul>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">6. Your Privacy Rights</h2>
			<p class="mb-4 text-muted">You have the right to:</p>
			<ul class="mb-4 list-disc space-y-2 pl-6 text-muted">
				<li>Access your personal information</li>
				<li>Correct inaccurate or incomplete data</li>
				<li>Delete your account and associated data</li>
				<li>Export your data in a portable format</li>
				<li>Opt-out of non-essential communications</li>
				<li>Withdraw consent for data processing</li>
			</ul>
			<p class="mb-4 text-muted">
				To exercise these rights, please contact us at <a
					href="mailto:hello@purveyors.io"
					class="text-accent hover:underline">hello@purveyors.io</a
				>.
			</p>
		</section>

		<section class="mb-8">
			<h2 id="analytics" class="mb-4 scroll-mt-24 text-xl font-semibold text-ink">
				7. Cookies and analytics
			</h2>
			<p class="mb-4 text-muted">
				We use essential cookies for sign-in and account security. If you allow optional analytics,
				Vercel Web Analytics and Speed Insights measure page visits, feature use and site
				performance. PostHog receives the calculator steps you complete, such as editing a quote or
				opening a live offer, along with the date, traffic category and a random visit ID. This ID
				stays in memory in this tab for up to 30 minutes and changes on reload. We do not send
				PostHog your account details, quote values or results, or record your screen. You can use
				Purveyors without allowing analytics. We save your choice in this browser’s local storage.
				You can change it here at any time.
			</p>
			<p aria-live="polite" class="mb-2 text-ink">
				Optional analytics: {$analyticsChoice === 'allowed' ? 'on' : 'off'}
			</p>
			<button
				disabled={!ready}
				class="mb-4 rounded-md border border-line px-4 py-2 font-medium text-ink"
				type="button"
				onclick={() => {
					failed = !chooseAnalytics($analyticsChoice === 'allowed' ? 'declined' : 'allowed');
				}}>{$analyticsChoice === 'allowed' ? 'Turn off analytics' : 'Allow analytics'}</button
			>
			{#if failed}<p role="alert">
					Your browser could not save this choice. Analytics are off for this page.
				</p>{/if}
			<p class="mb-4 text-muted">
				For account deletion, we temporarily store a signed reauthentication assertion in a secure,
				HTTP-only cookie. We clear it after the account-deletion request is accepted. We do not
				create an account-bound accepted, receipt, or completion cookie.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">8. International Data Transfers</h2>
			<p class="mb-4 text-muted">
				Your information may be transferred to and processed in countries other than your own. We
				ensure appropriate safeguards are in place for such transfers in accordance with applicable
				data protection laws.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">9. Data Retention</h2>
			<p class="mb-4 text-muted">
				We retain your personal information only as long as necessary to provide our services and
				comply with legal obligations. Account deletion immediately cancels the entire attached
				subscription, removes account-owned application data, and removes mutable links to
				payment-provider records. Stripe may retain transaction records and immutable historical
				references where required for payment processing, fraud prevention, tax, accounting, or
				other legal obligations. Remaining provider records are governed by Stripe's retention
				terms.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">10. Children's Privacy</h2>
			<p class="mb-4 text-muted">
				Our service is not intended for children under 13 years of age. We do not knowingly collect
				personal information from children under 13. If you believe we have collected information
				from a child under 13, please contact us immediately.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">11. Changes to This Privacy Policy</h2>
			<p class="mb-4 text-muted">
				We may update this Privacy Policy from time to time. We will notify you of any material
				changes by posting the new Privacy Policy on this page and updating the "Last updated" date.
				Your continued use of our service after any changes constitutes acceptance of the updated
				policy.
			</p>
		</section>

		<section class="mb-8">
			<h2 class="mb-4 text-xl font-semibold text-ink">12. Contact Information</h2>
			<p class="mb-4 text-muted">
				If you have any questions about this Privacy Policy or our privacy practices, please contact
				us:
			</p>
			<ul class="list-none space-y-2 text-muted">
				<li>
					Email: <a href="mailto:hello@purveyors.io" class="text-accent hover:underline"
						>hello@purveyors.io</a
					>
				</li>
				<li>
					Website: <a href="https://purveyors.io" class="text-accent hover:underline"
						>purveyors.io</a
					>
				</li>
			</ul>
		</section>
	</div>
</div>
