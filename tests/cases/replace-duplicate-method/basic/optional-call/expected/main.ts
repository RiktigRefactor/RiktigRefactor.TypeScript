export {};

function one() {
    return 1;
}

if (one?.() !== 1 || one() !== 1) throw new Error("wrong");
