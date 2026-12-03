export {};

function triple(factor: number): number {
    return factor * 3;
}

const answer = /*|*/triple(14);

if (answer !== 42) throw new Error("answer");
