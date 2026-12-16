import { tick } from 'svelte';
import { on } from 'svelte/events';
import { tabbable } from 'tabbable';

// Detail panels deliberately allow outside clicks. A canvas can also be a
// nonmodal region. Neither should turn the rest of the document inert.
type Options = {
	close: () => void;
	trap?: boolean;
	focusSurface?: boolean;
	detail?: boolean;
};
const details: HTMLElement[] = [];

export function panelKeyboard(
	node: HTMLElement,
	{ close, trap = true, focusSurface = false, detail = false }: Options
) {
	const trigger = document.activeElement;
	let active = true;
	if (detail) {
		details.push(node);
		node.dataset.detailDialog = 'true';
	}
	void tick().then(() => {
		if (!active || node.querySelector('[data-detail-dialog]')) return;
		const items = focusSurface ? [] : tabbable(node);
		// Detail headers can include external links before the close button.
		const first = detail ? (items.find((item) => item.matches('button')) ?? items[0]) : items[0];
		(first ?? node).focus();
	});

	function keydown(event: KeyboardEvent) {
		if (event.defaultPrevented || event.isComposing) return;
		const target = event.target instanceof Element ? event.target : null;
		const owner = target?.closest('[role="dialog"]');
		if (owner && owner !== node && !owner.contains(node)) return;
		if (event.key === 'Escape') {
			// Even if focus has moved to the workspace behind a detail,
			// only the top detail should close.
			if (detail ? details.at(-1) !== node : node.querySelector('[data-detail-dialog]')) return;
			event.preventDefault();
			event.stopPropagation();
			close();
			return;
		}
		if (!trap || event.key !== 'Tab' || !target || !node.contains(target)) return;
		// Re-evaluate after disclosure, disabled state or async content changes.
		const items = tabbable(node);
		const first = items[0];
		const last = items.at(-1);
		const focused = document.activeElement;
		if (!first) {
			event.preventDefault();
			node.focus();
		} else if (event.shiftKey && (focused === first || focused === node)) {
			event.preventDefault();
			last?.focus();
		} else if (!event.shiftKey && focused === last) {
			event.preventDefault();
			first.focus();
		}
	}
	const detach = on(node, 'keydown', keydown);
	const outside = detail ? on(window, 'keydown', keydown) : null;
	return () => {
		active = false;
		detach();
		outside?.();
		if (detail) {
			details.splice(details.indexOf(node), 1);
			delete node.dataset.detailDialog;
		}
		// The canvas retains its own focus across layout switches.
		if (focusSurface) return;
		const restore = () => {
			if (
				trigger instanceof HTMLElement &&
				trigger.isConnected &&
				!trigger.closest('[hidden],[inert]')
			)
				trigger.focus({ preventScroll: true });
		};
		if (detail) void tick().then(restore);
		else restore();
	};
}

export function detailDialog(node: HTMLElement, close: () => void) {
	const destroy = panelKeyboard(node, { detail: true, close: () => close() });
	return {
		update(next: () => void) {
			close = next;
		},
		destroy
	};
}
