function makeDoubler() {
    const double: any = ((): (n: number) => any => (n: number): any => { return n * 2 })();
    (globalThis as any).made = true
    return double(2)
}

if (makeDoubler() !== 4) throw new Error(String(makeDoubler()))

export {}
