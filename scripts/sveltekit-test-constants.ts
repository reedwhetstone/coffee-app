import type { Plugin } from 'vite';

const ID = 'virtual:sveltekit-test-constants';

/**
 * Sets SvelteKit's build constants (`__SVELTEKIT_PATHS_BASE__` and the rest) for tests that
 * start without them.
 *
 * Vite's `/@vite/env` script normally sets them, and it is the first module every Vitest worker
 * loads. Vitest 2 hands modules to workers through temporary files. On a cold start two workers
 * can write that first file at once, because Vitest awaits `mkdir` between checking for a write
 * in progress and starting its own. The second write empties the file while another worker reads
 * it, so the script does nothing and any test file that loads `$app/paths` fails with
 * "__SVELTEKIT_... is not defined". Later files are safe: by then the directory exists.
 */
export function svelteKitTestConstants(): Plugin {
	let define: Record<string, unknown> = {};
	return {
		name: 'sveltekit-test-constants',
		configResolved(config) {
			define = config.define ?? {};
		},
		resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
		load(id) {
			if (id !== `\0${ID}`) return;
			return Object.entries(define)
				.filter(([key]) => key.startsWith('__SVELTEKIT_'))
				.map(([key, value]) => {
					const name = JSON.stringify(key);
					const code = typeof value === 'string' ? value : JSON.stringify(value);
					return `if (!(${name} in globalThis)) globalThis[${name}] = ${code};`;
				})
				.join('\n');
		}
	};
}
