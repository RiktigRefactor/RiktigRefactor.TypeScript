function shipping(weight: number): number {
    return ((weight: number): number => {
        if (weight > 20) return 15;
        return 5;
    })(weight);
}

if (shipping(30) !== 15 || shipping(1) !== 5) throw new Error("shipping");

export {};
