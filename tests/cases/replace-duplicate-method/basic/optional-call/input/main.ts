export {};

function one() {
    return 1;
}

function /*|*/uno() {
    return 1;
}

if (uno?.() !== 1 || one() !== 1) throw new Error("wrong");
