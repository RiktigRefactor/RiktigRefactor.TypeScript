const limit = 7;

function other() {
    const limit = 1;
    return limit;
}

function use() {
    return limit;
}

if (other() !== 1 || use() !== 7) throw new Error("scopes");
export {};
