const readers: (() => string)[] = [];

function lastOf(names: string[]) {
    var name = "none";
    /*[*/readers.push(() => name);/*]*/
    for (var name of names) {}
    return readers[0]();
}

if (lastOf(["a", "b"]) !== "b") throw new Error(lastOf(["a", "b"]));

export {};
