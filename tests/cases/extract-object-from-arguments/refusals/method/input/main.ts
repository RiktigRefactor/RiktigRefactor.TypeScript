export {};

class Calc {
    /*|*/add(a: number, b: number) { return a + b; }
}
if (new Calc().add(1, 2) !== 3) throw new Error("add");
