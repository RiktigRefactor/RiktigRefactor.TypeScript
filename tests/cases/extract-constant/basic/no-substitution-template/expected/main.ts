const PLAIN = `plain`;

function plain() {
    return PLAIN;
}

if (plain() !== "plain") throw new Error("plain");
export {};
