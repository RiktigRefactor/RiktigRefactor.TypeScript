const EMPTY = "";

function empty() {
    return EMPTY;
}

if (empty() !== "") throw new Error("empty");
export {};
