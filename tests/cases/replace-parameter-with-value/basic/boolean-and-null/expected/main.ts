function describe(value: number) {
    let note: string | null = null;
    return String(note) + value;
}

if (describe(1) !== "null1") throw new Error(describe(1));
if (describe(2) !== "null2") throw new Error(describe(2));
