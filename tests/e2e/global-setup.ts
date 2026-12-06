import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default function globalSetup() {
	// The teardown removes only the roast batches created from here on, unless told otherwise.
	process.env.E2E_RUN_STARTED_AT = new Date().toISOString();

	if (!process.env.CI) {
		// Load .env first (Supabase vars), then .env.test (test credentials override)
		dotenv.config({ path: path.resolve(__dirname, '../../.env') });
		dotenv.config({ path: path.resolve(__dirname, '../../.env.test'), override: true });
	}

	const required = [
		'E2E_TEST_EMAIL',
		'PUBLIC_SUPABASE_URL',
		'PUBLIC_SUPABASE_ANON_KEY',
		'SUPABASE_SERVICE_ROLE_KEY'
	];
	const missing = required.filter((key) => !process.env[key]);

	if (missing.length > 0) {
		throw new Error(
			`Missing required E2E environment variables: ${missing.join(', ')}\n` +
				`Local: ensure .env has Supabase vars and .env.test has test credentials.\n` +
				`Fresh worktree: run \`pnpm worktree:bootstrap --link-env\` to link them from the primary checkout.\n` +
				`CI: add these as GitHub Secrets.`
		);
	}
}
