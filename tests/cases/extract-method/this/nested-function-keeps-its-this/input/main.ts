class Reader {
    offset = 10;
    read(first: { value: number }) {
        return /*[*/function (this: { value: number }) {
            return this.value;
        }.call(first) + this.offset/*]*/;
    }
}

if (new Reader().read({ value: 1 }) !== 11) throw new Error("read");

export {};
