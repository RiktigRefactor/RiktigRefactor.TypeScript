export function run(n: number) {
    function next(value: number) {
        return value + 1;
    }
    return /*[*/next(n) * 2/*]*/;
}

if (run(2) !== 6) throw new Error("run");
