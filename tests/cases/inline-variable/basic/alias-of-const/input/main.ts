export {};

const original = "abc";

function run() {
    const /*|*/alias = original;
    return alias.length + alias.length;
}

if (run() !== 6) throw new Error(String(run()));
