import { buildPublicMeta } from '$lib/seo/meta';
import type { DocsPage } from './content';

export function docsMeta(baseUrl: string, page?: DocsPage) {
	const path = page ? `/docs/${page.section}/${page.slug}` : '/docs';
	const title = page
		? `${page.title} | Purveyors Docs`
		: 'Purveyors docs | Parchment API and Purveyors CLI';
	const description =
		page?.summary ??
		'Purveyors documentation for product context, CLI workflows, and AI agent setup. Generated Parchment API docs live at api.purveyors.io/docs.';
	return buildPublicMeta({
		baseUrl,
		path,
		title,
		description,
		schemaData: {
			'@context': 'https://schema.org',
			'@type': page ? 'TechArticle' : 'CollectionPage',
			name: page?.title ?? title,
			...(page ? { headline: page.title } : {}),
			description,
			url: baseUrl + path
		}
	});
}
