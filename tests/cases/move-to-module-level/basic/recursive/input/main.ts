export {};

function outer(n: number) {
    function /*|*/factorial(k: number): number {
        return k <= 1 ? 1 : k * factorial(k - 1);
    }
    return factorial(n);
}

if (outer(5) !== 120) throw new Error(String(outer(5)));
