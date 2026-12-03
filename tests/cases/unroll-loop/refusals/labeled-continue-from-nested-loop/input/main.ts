export {};
let total = 0;
outer: /*|*/for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
        if (j === 1) continue outer;
        total += 1;
    }
}
if (total !== 3) throw new Error(String(total));
