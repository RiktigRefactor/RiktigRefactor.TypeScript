let remaining = 3;
function hasMore() {
    remaining--;
    return remaining > 0;
}
let iterations = 0;

while (/*[*/hasMore()/*]*/) {
    iterations++;
}

if (iterations !== 2) throw new Error("while");
export {};
