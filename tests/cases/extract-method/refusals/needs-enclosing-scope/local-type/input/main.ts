export function next(n: number) {
    type Id = number;
    return /*[*/(n as Id) + 1/*]*/;
}

if (next(2) !== 3) throw new Error("next");
