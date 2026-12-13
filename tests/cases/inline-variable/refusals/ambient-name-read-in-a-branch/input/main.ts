declare const maybeMissing: number;

function pick(useIt: boolean) {
    const /*|*/value = maybeMissing;
    return useIt ? value : 0;
}

let threw = false;
try {
    pick(false);
} catch {
    threw = true;
}
if (!threw) throw new Error("pick");
export {};
