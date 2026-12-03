export {};

function run() {
    const /*|*/defaults = { a: 1 };
    const copy: typeof defaults = { a: 2 };
    return defaults.a + copy.a;
}

if (run() !== 3) throw new Error("run");
