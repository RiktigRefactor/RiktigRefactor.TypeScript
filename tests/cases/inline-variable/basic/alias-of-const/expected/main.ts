export {};

const original = "abc";

function run() {
    return original.length + original.length;
}

if (run() !== 6) throw new Error(String(run()));
