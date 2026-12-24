function pick(kind: number): number {
    switch (kind) {
        case 0:
            const initial: number | undefined = 1;
            return initial ?? 0;
        default:
            let /*|*/unused = initial;
            return 2;
    }
}

let thrown = false;
try {
    pick(1);
} catch {
    thrown = true;
}
if (!thrown || pick(0) !== 1) throw new Error("pick");
