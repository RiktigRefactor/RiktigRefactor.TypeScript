export {};

function run(input: string) {
    let /*|*/snapshot = { name: input, tags: [1, "two", [input]], flag: false };
    return input.length;
}

if (run("abc") !== 3) throw new Error(String(run("abc")));
