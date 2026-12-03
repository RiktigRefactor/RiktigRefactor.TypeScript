function countDown(n: number): number {
    let step: number = 1;
    if (n <= 0) return 0;
    return 1 + countDown(n - step);
}

if (countDown(3) !== 3) throw new Error(String(countDown(3)));
