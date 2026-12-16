export type QuoteBasis = 'pound' | 'lot';
export interface RoastQuote {
	basis: QuoteBasis;
	weight: string;
	price: string;
	freight: string;
	loss: string;
}

// Text inputs preserve the difference between empty, zero and a malformed amount.
export function decimal(value: string) {
	const text = value.trim();
	return /^(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
}

export function estimateRoastedCost(quote: RoastQuote) {
	const green = decimal(quote.weight);
	const price = decimal(quote.price);
	const freight = quote.freight.trim() === '' ? null : decimal(quote.freight);
	const loss = decimal(quote.loss);
	const errors: Partial<Record<Exclude<keyof RoastQuote, 'basis'>, string>> = {};
	if (!Number.isFinite(green) || green <= 0) errors.weight = 'Enter a weight above 0 lb.';
	if (!Number.isFinite(price) || price < 0) errors.price = 'Enter a price of $0 or more.';
	if (freight !== null && (!Number.isFinite(freight) || freight < 0))
		errors.freight = 'Enter $0 or more, or leave blank.';
	if (!Number.isFinite(loss) || loss < 0 || loss >= 100)
		errors.loss = 'Enter 0% or more, below 100%.';
	if (Object.keys(errors).length) return { errors, result: null };

	// Use the buyer's quote, not a display price or an inferred supplier tier.
	const coffee = quote.basis === 'lot' ? price : green * price;
	const total = coffee + (freight ?? 0);
	const roasted = green * ((100 - loss) / 100);
	const perLb = total / roasted;
	if (roasted <= 0 || ![coffee, total, roasted, perLb].every(Number.isFinite)) {
		return {
			errors: { ...errors, weight: 'Check the size of the amounts entered.' },
			result: null
		};
	}
	return { errors, result: { coffee, freight, total, roasted, perLb, loss } };
}

export interface BagScenario {
	ounces: string;
	sale: string;
	roasting: string;
	packaging: string;
	target: string;
}

export function estimateBag(perLb: number | null, scenario: BagScenario) {
	const ounces = decimal(scenario.ounces);
	const sale = decimal(scenario.sale);
	const roasting = decimal(scenario.roasting);
	const packaging = decimal(scenario.packaging);
	const target = decimal(scenario.target);
	const errors: Partial<Record<keyof BagScenario, string>> = {};
	if (!Number.isFinite(ounces) || ounces <= 0) errors.ounces = 'Enter a positive bag weight.';
	if (!Number.isFinite(sale) || sale <= 0) errors.sale = 'Enter a positive selling price.';
	if (!Number.isFinite(roasting) || roasting < 0) errors.roasting = 'Enter $0 or more.';
	if (!Number.isFinite(packaging) || packaging < 0) errors.packaging = 'Enter $0 or more.';
	if (!Number.isFinite(target) || target < 0 || target >= 100)
		errors.target = 'Use 0% to less than 100%.';

	// Selling assumptions must not affect the cost of making a bag.
	if (
		perLb === null ||
		!Number.isFinite(perLb) ||
		perLb < 0 ||
		errors.ounces ||
		errors.roasting ||
		errors.packaging
	)
		return { errors, breakdown: null, result: null };
	const pounds = ounces / 16;
	const coffee = perLb * pounds;
	const laborAndEnergy = roasting * pounds;
	const cost = (perLb + roasting) * pounds + packaging;
	if (!Number.isFinite(cost)) return { errors, breakdown: null, result: null };
	const breakdown = { ounces, pounds, coffee, laborAndEnergy, packaging, cost };
	if (errors.sale || errors.target) return { errors, breakdown, result: null };
	const contribution = sale - cost;
	const margin = (contribution / sale) * 100;
	// Round the minimum price up, not to the nearest cent.
	const cents = (cost * 100) / (1 - target / 100);
	const required = Math.ceil(cents - Number.EPSILON * cents) / 100;
	if (![margin, required].every(Number.isFinite)) return { errors, breakdown, result: null };
	return { errors, breakdown, result: { cost, sale, target, contribution, margin, required } };
}

export function weightedLoss(
	profiles: ReadonlyArray<{ oz_in: number | null; oz_out: number | null }>
) {
	let input = 0,
		output = 0,
		count = 0;
	for (const { oz_in: green, oz_out: roasted } of profiles) {
		if (
			green == null ||
			roasted == null ||
			!Number.isFinite(green) ||
			!Number.isFinite(roasted) ||
			green <= 0 ||
			roasted <= 0 ||
			roasted > green
		)
			continue;
		input += green;
		output += roasted;
		count++;
	}
	return { count, percent: input > 0 ? (100 * (input - output)) / input : null };
}

export function usd(value: number) {
	return value > 0 && value < 0.005
		? '<$0.01'
		: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}
