export {};
let total = 0;
{
    let i: number = 1;
    for (let j = 0; j < 5; j++) {
        if (j === 1) continue;
        if (j === 3) break;
        total += i * 10 + j;
    }
    switch (i) {
        case 1:
            total += 100;
            break;
        default:
            total += 200;
    }
}
{
    let i: number = 2;
    for (let j = 0; j < 5; j++) {
        if (j === 1) continue;
        if (j === 3) break;
        total += i * 10 + j;
    }
    switch (i) {
        case 1:
            total += 100;
            break;
        default:
            total += 200;
    }
}
if (total !== 10 + 12 + 20 + 22 + 100 + 200) throw new Error(String(total));
