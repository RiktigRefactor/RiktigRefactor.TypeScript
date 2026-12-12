export function total(start: number | undefined) {
    let sum = start;
    sum = grow(sum);
    return sum;
}

function grow(sum: number | undefined): number | undefined {
    sum! += 2;
    (sum as number)++;
    return sum;
}

if (total(1) !== 4) throw new Error(String(total(1)));
