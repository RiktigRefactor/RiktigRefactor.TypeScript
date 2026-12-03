export {};

const offset = 10;

function run() {
    const /*|*/shifted = offset + 1;
    {
        const offset = 100;
        return shifted + offset;
    }
}

if (run() !== 111) throw new Error(String(run()));
