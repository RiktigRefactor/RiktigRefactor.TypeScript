export {};

function run(input: string) {
    return input.length;
}

if (run("abc") !== 3) throw new Error(String(run("abc")));
