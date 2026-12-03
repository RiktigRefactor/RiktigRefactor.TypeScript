function greeting() {
    let name: string = "world";
    return "hello " + name;
}

if (greeting() !== "hello world") throw new Error(greeting());
