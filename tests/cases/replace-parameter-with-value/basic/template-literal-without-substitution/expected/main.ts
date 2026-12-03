function tag(name: string) {
    let prefix: string = `id-`;
    return prefix + name;
}

if (tag("a") !== "id-a") throw new Error("bad");
