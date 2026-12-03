function direction(amount: number) {
    let mode: "up" | "down" = "up";
    return mode === "up" ? amount : -amount;
}

if (direction(3) !== 3) throw new Error("up");
