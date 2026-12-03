function countDown(n: number, /*|*/step: number): number {
    if (n <= 0) return 0;
    return 1 + countDown(n - step, 1);
}

if (countDown(3, 1) !== 3) throw new Error(String(countDown(3, 1)));
