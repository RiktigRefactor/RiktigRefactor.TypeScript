export function run(start: number) {
    let __proto__ = start;
    let other = 0;
    /*[*/__proto__ += 1;
    other = __proto__ * 2;/*]*/
    return __proto__ + other;
}

if (run(1) !== 6) throw new Error(String(run(1)));
