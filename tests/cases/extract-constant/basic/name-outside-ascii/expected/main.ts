const größe = "Ada";

function greeting() {
    return größe;
}

if (greeting() !== "Ada") throw new Error("greeting");
export {};
