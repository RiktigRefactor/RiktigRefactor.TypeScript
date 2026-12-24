const calls: number[] = [];
const two = {
    valueOf() {
        calls.push(1);
        return 2;
    },
};

function run(value: number): number {
    const /*|*/sum = value + 1;
    return sum + sum;
}

if (run(<number>(<unknown>two)) !== 6 || calls.length !== 1) throw new Error("run");
