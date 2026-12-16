import { buildPublicMeta } from '$lib/seo/meta';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const path = '/tools/green-to-roasted-cost';
	const title = 'Green to roasted coffee cost calculator';
	const description =
		'Estimate your cost per roasted pound and per 12 oz bag from a green coffee quote, shipping and roast weight loss. No account required.';
	return {
		meta: buildPublicMeta({
			baseUrl: url.origin,
			path,
			title: title + ' | Purveyors',
			description,
			schemaData: {
				'@context': 'https://schema.org',
				'@type': 'WebApplication',
				name: title,
				description,
				url: url.origin + path,
				applicationCategory: 'BusinessApplication',
				operatingSystem: 'Any',
				isAccessibleForFree: true
			}
		})
	};
};
