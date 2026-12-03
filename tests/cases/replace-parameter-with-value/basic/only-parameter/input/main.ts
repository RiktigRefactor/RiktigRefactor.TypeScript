function greeting(/*|*/name: string) {
    return "hello " + name;
}

if (greeting("world") !== "hello world") throw new Error(greeting("world"));
