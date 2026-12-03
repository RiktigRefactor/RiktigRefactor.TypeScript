export {};

function factorial(k: number): number {
    return k <= 1 ? 1 : k * factorial(k - 1);
}

function outer(n: number) {
    return factorial(n);
}

if (outer(5) !== 120) throw new Error(String(outer(5)));
