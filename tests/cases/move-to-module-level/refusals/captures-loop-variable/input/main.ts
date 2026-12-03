export {};

function outer() {
    let total = 0;
    for (let i = 0; i < 3; i++) {
        function /*|*/times(n: number) {
            return n * i;
        }
        total += times(2);
    }
    return total;
}

if (outer() !== 6) throw new Error(String(outer()));
