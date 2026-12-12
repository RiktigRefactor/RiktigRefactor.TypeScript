class Greeter {
    name = "Greeter";
    greet(punctuation: string) {
        return Greeter.#greeting(this, punctuation);
    }

    static #greeting(self: Greeter, punctuation: string): string {
        return "Hello, " + self.name + punctuation;
    }
}

const other = { name: "someone else" };
const greeting = Greeter.prototype.greet.call(other as Greeter, "!");
if (greeting !== "Hello, someone else!") throw new Error(greeting);

export {};
