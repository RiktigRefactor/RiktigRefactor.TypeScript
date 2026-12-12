function make(start: number) {
    return extracted(start);
}

function extracted(start: number): number {
    return function (this: { value: number }) {
        return this.value;
    }.call({ value: start });
}

if (make(4) !== 4) throw new Error("make");

export {};
