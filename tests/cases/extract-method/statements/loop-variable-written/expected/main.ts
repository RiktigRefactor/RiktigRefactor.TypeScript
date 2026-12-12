export function visited(limit: number) {
    const seen: number[] = [];
    for (let i = 0; i < limit; i++) {
        i = visit(seen, i);
    }
    return seen.join();
}

function visit(seen: number[], i: number): number {
    seen.push(i);
    if (i === 1) i += 10;
    return i;
}

if (visited(5) !== "0,1") throw new Error(visited(5));
