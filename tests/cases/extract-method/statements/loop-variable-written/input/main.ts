export function visited(limit: number) {
    const seen: number[] = [];
    for (let i = 0; i < limit; i++) {
        /*[*/seen.push(i);
        if (i === 1) i += 10;/*]*/
    }
    return seen.join();
}

if (visited(5) !== "0,1") throw new Error(visited(5));
