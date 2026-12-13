const target = {
    who() {
        return this === undefined ? "none" : "target";
    },
};

function run() {
    const /*|*/who = target.who;
    return (who)();
}

if (run() !== "none") throw new Error("run");
export {};
