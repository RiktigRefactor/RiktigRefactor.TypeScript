export {};

function later() {
    return "ok";
}

function outer() {
    const early = later();
    return early;
}

if (outer() !== "ok") throw new Error(outer());
