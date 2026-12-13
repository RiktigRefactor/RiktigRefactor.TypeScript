function capture() {
    const /*|*/value = later;
    return () => value;
}

let threw = false;
try {
    capture();
} catch {
    threw = true;
}
if (!threw) throw new Error("capture");

const later = 1;
export {};
