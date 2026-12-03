export {};

function run() {
    let sink: number;
    const copied = (/*|*/sink = 1);
    return copied;
}

if (run() !== 1) throw new Error("run");
