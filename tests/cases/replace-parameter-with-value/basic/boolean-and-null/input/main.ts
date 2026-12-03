function describe(value: number, /*|*/note: string | null) {
    return String(note) + value;
}

if (describe(1, null) !== "null1") throw new Error(describe(1, null));
if (describe(2, null) !== "null2") throw new Error(describe(2, null));
