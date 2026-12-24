class Source {
    static /*|*/amount(): number {
        return 1;
    }
}

function use(): number {
    return Source.amount();
}

if (use() !== 1) throw new Error("use");

class Target {}

new Target();
