const GREETING = "Hello, ";

function greet(name: string) {
    return GREETING + name;
}

if (greet("Ada") !== "Hello, Ada") throw new Error("greet");
export {};
