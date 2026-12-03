export {};
let total = 0;
/*|*/for (let i = 0; i < 2; i++) {
    inner: for (let j = 0; j < 3; j++) {
        if (j === 1) break inner;
        total += 1;
    }
}
if (total !== 2) throw new Error(String(total));
