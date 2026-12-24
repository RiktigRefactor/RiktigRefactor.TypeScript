function label(this: void, /*|*/prefix: string, name: string) {
    return prefix + ":" + name;
}

function run() {
    return [label("x", "a"), label("x", "b")].join();
}

if (run() !== "x:a,x:b") throw new Error(run());
