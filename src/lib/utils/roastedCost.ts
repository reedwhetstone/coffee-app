export type QuoteBasis = 'pound' | 'lot';
export interface RoastQuote {
	basis: QuoteBasis;
	weight: string;
	price: string;
	freight: string;
	loss: string;
}

// Text inputs preserve the difference between empty, zero and a malformed amount.
function decimal(value: string) {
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
