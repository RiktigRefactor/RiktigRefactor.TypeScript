function label(this: void, /*|*/prefix: string, name: string) {
    return prefix + ":" + name;
}

const labels = [label("a", "x"), label("b", "x")].join();
if (labels !== "a:x,b:x") throw new Error(labels);
