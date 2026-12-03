export {};

function outer() {
    function /*|*/parseInt(s: string) {
        return 42;
    }
    return parseInt("1");
}

if (outer() !== 42) throw new Error("wrong");
