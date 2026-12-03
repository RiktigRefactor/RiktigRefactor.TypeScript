export {};

function plusOne(n: number) {
    return n + 1;
}

function /*|*/inc(n: number) {
    return n + 1;
}

const results = [1, 2].map(inc);
if (results.join() !== "2,3" || plusOne(0) !== 1) throw new Error("wrong");
