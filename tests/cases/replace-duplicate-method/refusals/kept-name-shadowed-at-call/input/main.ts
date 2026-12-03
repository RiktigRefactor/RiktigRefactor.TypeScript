export {};

function kept(n: number) {
    return n + 1;
}

function /*|*/dup(n: number) {
    return n + 1;
}

function run() {
    const kept = (n: number) => n * 100;
    return dup(1) + kept(1);
}

if (run() !== 102 || kept(0) !== 1) throw new Error(String(run()));
