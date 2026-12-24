const calls: number[] = [];
const two = {
    valueOf() {
        calls.push(1);
        return 2;
    },
} as unknown as number;

function run(): number {
    const /*|*/sum = two + 1;
    return sum + sum;
}

if (run() !== 6 || calls.length !== 1) throw new Error("run");
