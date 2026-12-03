export {};

function outer() {
    function /*|*/pick(a: string): string;
    function pick(a: number): number;
    function pick(a: any) {
        return a;
    }
    return pick(1);
}

if (outer() !== 1) throw new Error("wrong");
