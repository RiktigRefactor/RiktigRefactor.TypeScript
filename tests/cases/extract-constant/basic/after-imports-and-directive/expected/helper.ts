export function equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(String(actual) + " !== " + String(expected));
}
