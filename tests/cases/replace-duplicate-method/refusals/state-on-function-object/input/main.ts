export {};

function countA(): number {
    (countA as any).calls = ((countA as any).calls ?? 0) + 1;
    return (countA as any).calls;
}

function /*|*/countB(): number {
    (countB as any).calls = ((countB as any).calls ?? 0) + 1;
    return (countB as any).calls;
}

const trace = [countA(), countB(), countB()];
if (trace.join() !== "1,1,2") throw new Error(trace.join());
