export {};
function firstOver(limit: number) {
    /*|*/for (let i = 1; i < 5; i++) {
        if (i * i > limit) {
            return i;
        }
    }
    return -1;
}
if (firstOver(5) !== 3 || firstOver(100) !== -1) throw new Error("wrong");
