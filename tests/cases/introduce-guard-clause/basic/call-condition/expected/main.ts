export {};

const seen: string[] = [];
function isReady(name: string) {
    seen.push(name);
    return name === "a";
}
function run(name: string) {
    if (!isReady(name)) {
        return;
    }
    seen.push("run " + name);
}

run("a");
run("b");
if (seen.join(",") !== "a,run a,b") throw new Error(seen.join(","));
