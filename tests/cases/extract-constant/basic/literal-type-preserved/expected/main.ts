const KIND = "circle";

type Kind = "circle" | "square";
function make(): { kind: Kind } {
    return { kind: KIND };
}

if (make().kind !== "circle") throw new Error("kind");
export {};
