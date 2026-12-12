export function read(value: number) {
    // @ts-expect-error: missing is not a member of number
    return /*[*/value.missing ?? 2/*]*/;
}

if (read(1) !== 2) throw new Error("read");
