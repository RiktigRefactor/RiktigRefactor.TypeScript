function describe(mode: "on" | "off") {
    return mode === "on" ? 1 : 0;
}

const mode = "on";
const value = describe(mode);

if (value !== 1) throw new Error("describe");
export {};
