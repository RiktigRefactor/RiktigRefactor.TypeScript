function make() {
    return /*[*/[1, 2]/*]*/;
}

make().push(3);
if (make().length !== 2) throw new Error("shared");
export {};
