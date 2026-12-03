export {};
async function run() {
    let total = 0;
    /*|*/for await (const n of [1, 2]) {
        total += n;
    }
    return total;
}
run().then((total) => {
    if (total !== 3) throw new Error(String(total));
});
