export {};

const trace: string[] = [];
const key = {
    toString() {
        trace.push("key");
        return "k";
    },
};

function run() {
    let /*|*/obj = { [key as any]: 1 };
    return trace.join();
}

if (run() !== "key") throw new Error(run());
