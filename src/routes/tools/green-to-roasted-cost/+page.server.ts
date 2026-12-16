import { buildPublicMeta } from '$lib/seo/meta';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const path = '/tools/green-to-roasted-cost';
	const title = 'Green to roasted coffee cost calculator';
	const description =
		'Calculate coffee cost per roasted pound, then add roasting and packaging to estimate your cost per bag, margin and target price.';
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
