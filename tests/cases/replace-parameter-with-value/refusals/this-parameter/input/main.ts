function label(/*|*/this: void, name: string) {
    return ":" + name;
}

if (label("x") !== ":x") throw new Error("label");
