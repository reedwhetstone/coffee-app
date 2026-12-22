// Happy DOM has no layout engine and gives summary a negative tabIndex.
// Browser tests exercise the library's normal visibility and tab-order checks.
import { vi } from 'vitest';
vi.mock('tabbable', async (original) => {
	const lib = await original<typeof import('tabbable')>();
	return {
		...lib,
		tabbable: (node: HTMLElement) => {
			for (const summary of node.querySelectorAll<HTMLElement>('summary:not([tabindex])'))
				summary.tabIndex = 0;
			return lib.tabbable(node, { displayCheck: 'none' });
		}
	};
});
