export {};

class Target {}

class Source {
    static /*|*/twice(value: number) {
        return value * 2;
    }
}

const source: any = Source;
if (source.twice(2) + Source.twice(1) !== 6 || !Target) throw new Error("twice");
