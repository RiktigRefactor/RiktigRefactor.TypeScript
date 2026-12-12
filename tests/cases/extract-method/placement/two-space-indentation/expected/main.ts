export function total(values: number[]): number {
  let result = 0;
  result = sum(values, result);
  return result;
}

function sum(values: number[], result: number): number {
  for (const value of values) {
    result += value;
  }
  return result;
}

if (total([1, 2, 3]) !== 6) throw new Error("total");
