export {};

function run() {
    const /*|*/ids: readonly number[] = [1, 2];
    return ids.length;
}

if (run() !== 2) throw new Error("run");
