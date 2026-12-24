const seen = new Set<unknown>();

export function run() {
    function /*|*/visit() {
        seen.add(visit);
    }
    visit();
}

run();
run();
if (seen.size !== 2) throw new Error("same function");
