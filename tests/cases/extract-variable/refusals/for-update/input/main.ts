let updates = 0;
function advance() {
    updates++;
    return 1;
}
let sum = 0;

for (let i = 0; i < 3; i += /*[*/advance()/*]*/) {
    sum += i;
}

if (sum !== 3 || updates !== 3) throw new Error("for");
export {};
