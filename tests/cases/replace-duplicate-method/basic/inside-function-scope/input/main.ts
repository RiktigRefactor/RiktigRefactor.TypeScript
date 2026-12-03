export {};

function run() {
    function shout(text: string) {
        return text.toUpperCase() + "!";
    }
    function /*|*/yell(text: string) {
        return text.toUpperCase() + "!";
    }
    return shout("a") + yell("b");
}

if (run() !== "A!B!") throw new Error(run());
