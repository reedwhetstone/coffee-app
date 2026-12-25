<script lang="ts">
	import TastingNotesRadar from '$lib/components/TastingNotesRadar.svelte';
	import FlavorNotesPanel from '$lib/components/catalog/FlavorNotesPanel.svelte';
	import CuppingNotesForm from '../CuppingNotesForm.svelte';
	import { checkRole } from '$lib/types/auth.types';
	import type { TastingNotes } from '$lib/types/coffee.types';
	import type { InventoryWithCatalog } from '$lib/types/component.types';

	const tastingNoteFields = ['body', 'flavor', 'acidity', 'sweetness', 'fragrance_aroma'] as const;

	let { selectedBean, role, userTastingNotes, canManagePortfolio, onSave } = $props<{
		selectedBean: InventoryWithCatalog;
		role?: 'viewer' | 'member' | 'admin';
		userTastingNotes: TastingNotes | null;
		canManagePortfolio: boolean;
		onSave: (notes: TastingNotes, rating: number | null) => Promise<boolean>;
	}>();

	let showCuppingForm = $state(false);
	let wordsLocked = $derived(!checkRole(role, 'member'));
</script>

<div class="space-y-6">
	{#if showCuppingForm}
		<CuppingNotesForm
			initialNotes={userTastingNotes}
			initialRating={selectedBean.rank}
			coffee={selectedBean.coffee_catalog}
			{wordsLocked}
			onSave={async (notes, rating) => {
				const saved = await onSave(notes, rating);
				if (saved) {
					showCuppingForm = false;
				}
			}}
			onCancel={() => (showCuppingForm = false)}
		/>
	{:else}
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
			<div class="space-y-4">
				<div class="rounded-lg bg-surface-canvas p-4 ring-1 ring-line">
					<h3 class="font-semibold text-ink">Your tasting profile</h3>
					{#if userTastingNotes}
						<div class="mx-auto mt-2 max-w-[300px] [&>div]:block">
							<TastingNotesRadar {userTastingNotes} size={260} responsive={true} />
						</div>
					{:else}
						<p class="mt-1 text-sm text-muted">
							{canManagePortfolio
								? 'Score a cup to see its profile here.'
								: 'No cupping notes yet.'}
						</p>
					{/if}
					{#if canManagePortfolio}
						<button
							onclick={() => (showCuppingForm = true)}
							class="mt-3 rounded-md bg-accent px-3 py-1 text-sm font-medium text-ink transition-all duration-200 hover:bg-opacity-90 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
						>
							{userTastingNotes ? 'Edit' : 'Add'} Cupping Notes
						</button>
					{/if}
				</div>
				<div class="rounded-lg bg-surface-canvas p-4 ring-1 ring-line">
					<h4 class="mb-2 font-medium text-ink">Your Rating</h4>
					{#if selectedBean.rank != null && typeof selectedBean.rank === 'number'}
						<div class="flex items-center gap-3">
							<span class="text-2xl font-bold text-accent">
								{selectedBean.rank % 1 === 0 ? selectedBean.rank : selectedBean.rank.toFixed(1)}
							</span>
							<span class="text-muted">/10</span>
						</div>
					{:else}
						<p class="text-sm text-muted">No rating yet</p>
					{/if}
				</div>
			</div>

			<div class="space-y-4">
				{#if userTastingNotes}
					{@const notes = userTastingNotes}
					<div class="rounded-lg bg-surface-canvas p-4 ring-1 ring-line">
						<h4 class="mb-3 font-medium text-ink">Your Cupping Notes</h4>
						<div class="space-y-2">
							{#each tastingNoteFields as key}
								{@const note = notes[key]}
								<div class="flex items-start justify-between gap-3">
									<span class="shrink-0 text-sm capitalize text-muted">
										{key.replace('_', ' ')}:
									</span>
									<div class="flex min-w-0 items-center gap-2">
										<div
											class="h-3 w-3 shrink-0 rounded-full"
											style="background-color: {note.color}"
										></div>
										<span class="min-w-0 break-words text-sm font-medium text-ink">
											{note.tag}
										</span>
										<span class="shrink-0 text-xs text-muted">({note.score}/5)</span>
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}
				<FlavorNotesPanel
					coffee={selectedBean.coffee_catalog}
					locked={wordsLocked}
					title="Supplier's flavor notes"
					surfaceClass="bg-surface-canvas ring-1 ring-line"
				/>
			</div>
		</div>
	{/if}
</div>
