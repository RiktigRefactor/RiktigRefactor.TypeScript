export {};

function first(x: bigint) {
    return x * 10n;
}

function /*|*/second(x: bigint) {
    return x * 20n;
}

if (first(2n) !== 20n || second(2n) !== 40n) throw new Error("wrong");
