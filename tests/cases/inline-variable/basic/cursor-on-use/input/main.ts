export {};

function run() {
    const label = "id";
    return label + "-" + /*|*/label;
}

if (run() !== "id-id") throw new Error(run());
