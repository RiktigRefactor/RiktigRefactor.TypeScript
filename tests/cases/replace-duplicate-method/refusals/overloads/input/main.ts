export {};

function kept(n: number): number;
function kept(n: string): string;
function kept(n: any) {
    return n;
}

function /*|*/dup(n: number): number;
function dup(n: string): string;
function dup(n: any) {
    return n;
}

if (kept(1) !== 1 || dup("a") !== "a") throw new Error("wrong");
