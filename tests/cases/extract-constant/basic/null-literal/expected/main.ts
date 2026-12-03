const NOTHING = null;

function isNothing(value: string | null) {
    return value === NOTHING;
}

if (!isNothing(null) || isNothing("a")) throw new Error("null");
export {};
