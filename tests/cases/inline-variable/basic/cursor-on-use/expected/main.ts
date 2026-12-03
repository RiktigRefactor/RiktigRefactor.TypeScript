export {};

function run() {
    return "id" + "-" + "id";
}

if (run() !== "id-id") throw new Error(run());
