export {};

function run() {
    function shout(text: string) {
        return text.toUpperCase() + "!";
    }
    return shout("a") + shout("b");
}

if (run() !== "A!B!") throw new Error(run());
