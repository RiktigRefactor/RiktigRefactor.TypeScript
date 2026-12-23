function answer() {
    /*[*/return helper();/*]*/
    function helper() {
        return 42;
    }
}

if (answer() !== 42) throw new Error("answer");

export {};
