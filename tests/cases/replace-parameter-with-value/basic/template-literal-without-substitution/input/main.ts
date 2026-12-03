function tag(/*|*/prefix: string, name: string) {
    return prefix + name;
}

if (tag(`id-`, "a") !== "id-a") throw new Error("bad");
