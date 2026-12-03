function describe(mode: "on" | "off") {
    return mode === "on" ? 1 : 0;
}

const value = describe(/*[*/"on"/*]*/);

if (value !== 1) throw new Error("describe");
export {};
