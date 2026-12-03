export {};

let count = 0;
function visit(skip: boolean) {
    if (skip) {
        return;
    }
    count++;
}

visit(true);
visit(false);
if (count !== 1) throw new Error(String(count));
