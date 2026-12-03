export {};

function run(first: number) {
    const /*|*/args = arguments;
    return (function () {
        return args[0];
    })();
}

if (run(4) !== 4) throw new Error("run");
