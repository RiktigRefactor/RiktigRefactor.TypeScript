class Registry {
    static names: string[] = [];
    static {
        /*[*/Registry.names.push("first");/*]*/
    }
}

if (Registry.names.join() !== "first") throw new Error("names");

export {};
