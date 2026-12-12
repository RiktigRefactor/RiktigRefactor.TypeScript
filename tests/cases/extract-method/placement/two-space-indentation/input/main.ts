export function total(values: number[]): number {
  let result = 0;
  /*[*/for (const value of values) {
    result += value;
  }/*]*/
  return result;
}

if (total([1, 2, 3]) !== 6) throw new Error("total");
