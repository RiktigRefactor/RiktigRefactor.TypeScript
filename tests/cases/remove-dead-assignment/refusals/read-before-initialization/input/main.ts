export {};

function run() {
    let /*|*/early = later;
    return "ok";
}

let outcome = "";
try {
    run();
    outcome = "ok";
} catch (error) {
    outcome = "threw";
}
const later = 1;

if (outcome !== "threw" || later !== 1) throw new Error(outcome);
