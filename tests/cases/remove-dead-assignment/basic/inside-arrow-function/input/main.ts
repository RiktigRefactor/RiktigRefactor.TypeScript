export {};

const run = (input: number) => {
    let /*|*/unused = -input;
    return input + 1;
};

if (run(1) !== 2) throw new Error(String(run(1)));
