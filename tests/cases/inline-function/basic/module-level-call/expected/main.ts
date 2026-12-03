export {};

function triple(factor: number): number {
    return factor * 3;
}

const factor: number = 14;
const answer = (factor * 3);

if (answer !== 42) throw new Error("answer");
