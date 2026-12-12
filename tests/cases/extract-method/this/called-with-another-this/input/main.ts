class Greeter {
    name = "Greeter";
    greet(punctuation: string) {
        return /*[*/"Hello, " + this.name + punctuation/*]*/;
    }
}

const other = { name: "someone else" };
const greeting = Greeter.prototype.greet.call(other as Greeter, "!");
if (greeting !== "Hello, someone else!") throw new Error(greeting);

export {};
