export {};

const größe = 1;

function outer() {
    function /*|*/größe() {
        return 3;
    }
    return größe();
}

if (outer() + größe !== 4) throw new Error("outer");
