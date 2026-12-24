export {};

class Target {}

class Source {
    static /*|*/twice(value: number) {
        return value * 2;
    }
}

if (!("twice" in Source) || Source.twice(1) !== 2 || !Target) throw new Error("twice");
