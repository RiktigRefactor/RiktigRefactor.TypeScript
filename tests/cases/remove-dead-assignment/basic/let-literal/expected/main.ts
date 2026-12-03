export {};

function run() {
    return "done";
}

if (run() !== "done") throw new Error(run());
