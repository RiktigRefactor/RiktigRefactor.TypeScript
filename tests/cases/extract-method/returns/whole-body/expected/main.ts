function shipping(weight: number): number {
    return extracted(weight);
}

function extracted(weight: number): number {
    if (weight > 20) return 15;
    return 5;
}

if (shipping(30) !== 15 || shipping(1) !== 5) throw new Error("shipping");

export {};
