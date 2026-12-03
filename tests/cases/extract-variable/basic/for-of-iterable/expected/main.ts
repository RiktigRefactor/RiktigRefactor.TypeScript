let calls = 0;
function makeItems() {
    calls++;
    return [1, 2, 3];
}
let sum = 0;

const items = makeItems();
for (const item of items) {
    sum += item;
}

if (sum !== 6 || calls !== 1) throw new Error("for-of");
export {};
