function addTo(total: number, /*|*/amount: number) {
    return total + amount;
}

const direct = addTo(1, 2);
const viaMap = [1, 2].map((n) => addTo(n, 2));
const viaCallback = [3].map(addTo);
if (direct !== 3 || viaMap.join() !== "3,4" || viaCallback.length !== 1) throw new Error("bad");
