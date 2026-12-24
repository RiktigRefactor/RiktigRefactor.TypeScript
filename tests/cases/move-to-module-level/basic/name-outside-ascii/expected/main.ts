export {};

function größe() {
    return 3;
}

function outer() {
    return größe();
}

if (outer() !== 3) throw new Error("outer");
