export {};

let count = 0;
function visit(a: boolean, b: boolean) {
    if (!(a && b)) {
        return;
    }
    count++;
}

visit(true, true);
visit(true, false);
visit(false, true);
if (count !== 1) throw new Error(String(count));
