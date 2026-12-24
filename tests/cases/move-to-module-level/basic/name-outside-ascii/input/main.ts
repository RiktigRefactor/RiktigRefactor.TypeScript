export {};

function outer() {
    function /*|*/größe() {
        return 3;
    }
    return größe();
}

if (outer() !== 3) throw new Error("outer");
