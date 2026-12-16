<script lang="ts">
	import { panelKeyboard } from '$lib/utils/panelKeyboard';
	import Canvas from '$lib/components/canvas/Canvas.svelte';
	import type { BlockAction } from '$lib/types/genui';

	let {
		open,
		overlay,
		expanded,
		canExpand,
		onClose,
		onToggleExpand,
		onAction,
		onScrollToMessage,
		onExecuteAction
	} = $props<{
		open: boolean;
		overlay: boolean;
		expanded: boolean;
		canExpand: boolean;
		onClose: () => void;
		onToggleExpand: () => void;
		onAction: (action: BlockAction) => void;
		onScrollToMessage: (messageId: string) => void;
		onExecuteAction: (
			executionId: string,
			actionType: string,
			fields: Record<string, unknown>,
			blockId?: string
		) => Promise<unknown>;
	}>();
	let surface = $state<HTMLDivElement>();
	let hasOpened = $state(false);
	$effect(() => {
		if (open) hasOpened = true;
	});

	$effect(() => {
		if (!open || !surface) return;
		return panelKeyboard(surface, { close: () => onClose(), trap: overlay, focusSurface: true });
	});
	$effect(() => {
		if (!open || !overlay) return;
		const previous = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = previous;
		};
	});

	// No second canvas is mounted for mobile or expanded mode. Local proposal
	// edits and requests survive closing, resizing, and switching presentation.
</script>

<div
	bind:this={surface}
	hidden={!open}
	role={overlay ? 'dialog' : 'region'}
	aria-modal={overlay ? true : undefined}
	aria-label="Canvas"
	tabindex="-1"
	class="evidence-workspace min-h-0 min-w-0 flex-1 flex-col bg-surface-canvas outline-none {overlay
		? 'fixed inset-0 z-[70]'
		: 'relative border-l border-line'}"
>
	{#if hasOpened}
		<Canvas
			{onAction}
			{onScrollToMessage}
			{onExecuteAction}
			{onClose}
			{canExpand}
			{expanded}
			{onToggleExpand}
		/>
	{/if}
</div>

<style>
	.evidence-workspace:not([hidden]) {
		display: flex;
	}
</style>
