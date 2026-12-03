let calls = 0;
function ready() {
    calls++;
    return true;
}

const isReady = ready();
const label = isReady ? "yes" : "no";

if (label !== "yes" || calls !== 1) throw new Error("conditional");
export {};
