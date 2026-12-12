export function totals(prices: number[], discount: number): number[] {
    return prices.map((price) => /*[*/price - price * discount/*]*/);
}

if (totals([10, 20], 0.5).join() !== "5,10") throw new Error(totals([10, 20], 0.5).join());
