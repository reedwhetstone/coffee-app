<script lang="ts">
	import { onMount } from 'svelte';
	import type { TastingNotes, RadarDataPoint } from '$lib/types/coffee.types';

	/**
	 * Five scores as circles. `userTastingNotes` are the viewer's own cupping scores;
	 * `tastingNotes` are the estimates in published Market Briefs and saved Cherry canvases.
	 */
	let {
		tastingNotes = null,
		userTastingNotes = null,
		size = 120,
		responsive = false,
		lazy = true
	} = $props<{
		tastingNotes?: TastingNotes | null;
		userTastingNotes?: TastingNotes | null;
		size?: number;
		responsive?: boolean;
		lazy?: boolean;
	}>();

	let svgElement = $state<SVGSVGElement>();
	let mounted = $state(false);
	let d3Loaded = $state(false);
	let isVisible = $state(false);
	let containerElement: HTMLElement;

	// The labels sit outside the circle, inside the chart's own box.
	let radius = $derived(size / 2 - (size >= 200 ? 26 : 10));
	let center = $derived(size / 2);
	const levels = 5; // 1-5 scale

	// Transform tasting notes to radar data
	let notes = $derived(userTastingNotes ?? tastingNotes);
	let radarData = $derived(notes ? transformToRadarData(notes) : []);

	function transformToRadarData(notes: TastingNotes): RadarDataPoint[] {
		const axes = ['Body', 'Flavor', 'Acidity', 'Sweetness', 'Aroma'];
		const noteKeys = ['body', 'flavor', 'acidity', 'sweetness', 'fragrance_aroma'] as const;

		return axes.map((axis, i) => {
			const noteKey = noteKeys[i];
			const note = notes[noteKey];
			return {
				axis,
				value: note?.score || 0,
				color: note?.color || '#ccc',
				tag: note?.tag || ''
			};
		});
	}

	async function loadD3AndDraw() {
		if (!d3Loaded) {
			// Dynamically import D3 when needed
			const d3Module = await import('d3');
			window.d3 = d3Module; // Store for use in drawChart
			d3Loaded = true;
		}
		drawChart();
	}

	function drawChart() {
		if (!mounted || !svgElement || radarData.length === 0 || !d3Loaded || !window.d3) return;

		const { select } = window.d3;
		const svg = select(svgElement);
		svg.selectAll('*').remove(); // Clear previous content

		const g = svg.append('g');

		// Draw concentric circles (background grid)
		for (let i = 1; i <= levels; i++) {
			g.append('circle')
				.attr('cx', center)
				.attr('cy', center)
				.attr('r', (radius / levels) * i)
				.attr('fill', 'none')
				.attr('stroke', '#e5e7eb')
				.attr('stroke-width', 1)
				.attr('opacity', 0.1);
		}

		// Draw axis lines (neutral color)
		const angleSlice = (Math.PI * 2) / radarData.length;
		radarData.forEach((d, i) => {
			const angle = angleSlice * i - Math.PI / 2;
			const x2 = center + radius * Math.cos(angle);
			const y2 = center + radius * Math.sin(angle);

			g.append('line')
				.attr('x1', center)
				.attr('y1', center)
				.attr('x2', x2)
				.attr('y2', y2)
				.attr('stroke', '#e5e7eb')
				.attr('stroke-width', 1)
				.attr('opacity', 0.2);

			// Add axis labels
			const labelDistance = radius + (size >= 200 ? 14 : 8);
			const labelX = center + labelDistance * Math.cos(angle);
			const labelY = center + labelDistance * Math.sin(angle);

			g.append('text')
				.attr('x', labelX)
				.attr('y', labelY)
				.attr('text-anchor', 'middle')
				.attr('dominant-baseline', 'middle')
				.attr('font-size', '8px')
				.attr('fill', '#6b7280')
				.attr('font-weight', '500')
				.text(d.axis);
		});

		const owner = userTastingNotes ? 'Your' : 'AI';
		radarData.forEach((d, i) => {
			if (d.value <= 0) return;
			const angle = angleSlice * i - Math.PI / 2;
			// The circle's diameter is the score, and it touches the center of the chart.
			const circleRadius = (d.value / 2) * (radius / levels);
			g.append('circle')
				.attr('cx', center + circleRadius * Math.cos(angle))
				.attr('cy', center + circleRadius * Math.sin(angle))
				.attr('r', circleRadius)
				.attr('fill', d.color)
				.attr('fill-opacity', 0.5)
				.attr('stroke', d.color)
				.attr('stroke-width', 1)
				.attr('data-axis', d.axis)
				.append('title')
				.text(`${owner} ${d.axis.toLowerCase()}: ${d.tag ? `${d.tag} ` : ''}(${d.value}/5)`);
		});
	}

	onMount(() => {
		mounted = true;

		// Set up intersection observer if lazy loading is enabled
		if (lazy && containerElement) {
			const observer = new IntersectionObserver(
				([entry]) => {
					if (entry.isIntersecting) {
						isVisible = true;
						observer.unobserve(containerElement);
						// Use requestIdleCallback for better performance
						if (typeof requestIdleCallback !== 'undefined') {
							requestIdleCallback(() => loadD3AndDraw());
						} else {
							setTimeout(() => loadD3AndDraw(), 0);
						}
					}
				},
				{ threshold: 0.1, rootMargin: '50px' }
			);
			observer.observe(containerElement);

			return () => observer.unobserve(containerElement);
		} else {
			// If not lazy, load immediately
			isVisible = true;
			loadD3AndDraw();
		}
	});

	$effect(() => {
		if (mounted && d3Loaded && isVisible && radarData.length > 0) {
			drawChart();
		}
	});
</script>

<div class="tasting-radar" bind:this={containerElement}>
	{#if !isVisible || !d3Loaded}
		<!-- Loading skeleton -->
		<div
			class="flex animate-pulse items-center justify-center rounded-lg bg-surface-panel/50 {responsive
				? 'aspect-square'
				: ''}"
			style={responsive ? '' : `width: ${size}px; height: ${size}px;`}
		>
			<div class="h-4 w-4 animate-pulse rounded-full bg-accent/20"></div>
		</div>
	{:else if radarData.length > 0}
		<svg
			bind:this={svgElement}
			width={responsive ? '100%' : size}
			height={responsive ? '100%' : size}
			viewBox="0 0 {size} {size}"
			role="img"
			aria-label={radarData.map((d) => `${d.axis} ${d.value} of 5`).join(', ')}
			class="overflow-visible {responsive ? 'aspect-square' : ''}"
		></svg>
	{:else}
		<!-- Fallback for missing data -->
		<div
			class="flex items-center justify-center rounded-lg border border-line bg-surface-panel {responsive
				? 'aspect-square'
				: ''}"
			style={responsive ? '' : `width: ${size}px; height: ${size}px;`}
		>
			<span class="text-xs text-muted">No tasting data</span>
		</div>
	{/if}
</div>

<style>
	.tasting-radar {
		display: inline-block;
	}
</style>
