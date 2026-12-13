declare const maybeMissing: number;

function kind() {
    const /*|*/value = maybeMissing;
    return typeof value;
}

let threw = false;
try {
    kind();
} catch {
    threw = true;
}
if (!threw) throw new Error("kind");
export {};
