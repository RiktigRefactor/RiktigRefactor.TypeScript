function makeDoubler() {
    const double: any = doubler();
    (globalThis as any).made = true
    return double(2)
}

function doubler(): (n: number) => any {
    return (n: number): any => { return n * 2 };
}

if (makeDoubler() !== 4) throw new Error(String(makeDoubler()))

export {}
