export {};
function firstOver(limit: number) {
    {
        let i: number = 1;
        if (i * i > limit) {
            return i;
        }
    }
    {
        let i: number = 2;
        if (i * i > limit) {
            return i;
        }
    }
    {
        let i: number = 3;
        if (i * i > limit) {
            return i;
        }
    }
    {
        let i: number = 4;
        if (i * i > limit) {
            return i;
        }
    }
    return -1;
}
if (firstOver(5) !== 3 || firstOver(100) !== -1) throw new Error("wrong");
