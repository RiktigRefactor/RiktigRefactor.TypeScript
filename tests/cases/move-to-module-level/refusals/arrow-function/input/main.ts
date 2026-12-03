export {};

function outer() {
    const /*|*/inner = () => 1;
    return inner();
}

if (outer() !== 1) throw new Error("wrong");
