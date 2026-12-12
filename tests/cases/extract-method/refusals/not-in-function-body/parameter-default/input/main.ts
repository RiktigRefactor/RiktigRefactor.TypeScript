export function pad(width: number, total = /*[*/width * 2/*]*/) {
    return total;
}

if (pad(3) !== 6) throw new Error("pad");
