export {};

function first(count: number) {
    count++;
    return count;
}

function /*|*/second(count: number) {
    count--;
    return count;
}

if (first(2) !== 3 || second(2) !== 1) throw new Error("wrong");
