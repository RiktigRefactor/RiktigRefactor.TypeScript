function isNothing(value: string | null) {
    return value === /*[*/null/*]*/;
}

if (!isNothing(null) || isNothing("a")) throw new Error("null");
export {};
