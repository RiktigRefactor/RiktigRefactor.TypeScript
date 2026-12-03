export {};
let total = 0;
/*|*/for (const n of [] as number[]) {
    total += n;
}
if (total !== 0) throw new Error(String(total));
