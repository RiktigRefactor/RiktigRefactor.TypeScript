function countOf(..._values: unknown[]) {
    return /*[*/Object.keys({ [arguments.length]() { return 1; } })[0]/*]*/;
}

if (countOf(5, 6) !== "2") throw new Error(countOf(5, 6));

export {};
