function direction(/*|*/mode: "up" | "down", amount: number) {
    return mode === "up" ? amount : -amount;
}

if (direction("up", 3) !== 3) throw new Error("up");
