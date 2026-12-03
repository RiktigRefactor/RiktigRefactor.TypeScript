type Kind = "circle" | "square";
function make(): { kind: Kind } {
    return { kind: /*[*/"circle"/*]*/ };
}

if (make().kind !== "circle") throw new Error("kind");
export {};
