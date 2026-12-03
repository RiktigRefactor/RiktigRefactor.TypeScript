export {};

let count = 0;
function visit(n: number) {
    if (!(n < 1)) {
        return;
    }
    count++;
}

visit(0);
visit(NaN);
visit(5);
if (count !== 1) throw new Error(String(count));
