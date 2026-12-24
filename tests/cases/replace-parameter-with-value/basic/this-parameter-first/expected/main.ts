function label(this: void, name: string) {
    let prefix: string = "x";
    return prefix + ":" + name;
}

function run() {
    return [label("a"), label("b")].join();
}

if (run() !== "x:a,x:b") throw new Error(run());
