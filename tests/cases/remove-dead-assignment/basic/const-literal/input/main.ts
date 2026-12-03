export {};

function run() {
    const /*|*/unusedLabel = "x" + "y";
    return 7;
}

if (run() !== 7) throw new Error(String(run()));
