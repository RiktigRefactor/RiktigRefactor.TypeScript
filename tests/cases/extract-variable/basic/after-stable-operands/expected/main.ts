const trace: string[] = [];
function step() {
    trace.push("step");
    return 3;
}
function add(a: number, b: number, c: number) {
    return a + b + c;
}
const two = 2;

const third = step();
const sum = add(1, two, third);

if (sum !== 6 || trace.join() !== "step") throw new Error("sum");
export {};
