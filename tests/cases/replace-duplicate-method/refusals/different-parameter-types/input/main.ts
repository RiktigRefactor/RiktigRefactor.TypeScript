export {};

function show(value: number | string) {
    return String(value);
}

function /*|*/render(value: number) {
    return String(value);
}

if (show("a") !== "a" || render(1) !== "1") throw new Error("wrong");
