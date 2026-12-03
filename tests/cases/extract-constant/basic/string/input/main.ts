function greet(name: string) {
    return /*[*/"Hello, "/*]*/ + name;
}

if (greet("Ada") !== "Hello, Ada") throw new Error("greet");
export {};
