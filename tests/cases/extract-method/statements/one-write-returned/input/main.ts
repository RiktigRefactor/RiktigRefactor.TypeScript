export function step(start: number) {
    let a = start;
    /*[*/a = a * 3;
    a += 1;/*]*/
    return a;
}

if (step(2) !== 7) throw new Error(String(step(2)));
