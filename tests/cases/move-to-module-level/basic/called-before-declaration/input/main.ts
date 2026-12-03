export {};

function outer() {
    const early = later();
    function /*|*/later() {
        return "ok";
    }
    return early;
}

if (outer() !== "ok") throw new Error(outer());
