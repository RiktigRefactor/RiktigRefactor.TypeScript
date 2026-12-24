class Source {
    static /*|*/toString(): string {
        return "Source!";
    }
}

class Target {}

if (`${Source}` !== "Source!") throw new Error(`${Source}`);
