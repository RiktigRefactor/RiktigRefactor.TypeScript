export {};

export function keep(n: number) {
    return n + 1;
}

export function /*|*/dup(n: number) {
    return n + 1;
}

if (keep(1) !== 2 || dup(1) !== 2) throw new Error("wrong");
