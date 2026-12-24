function* count(limit: number): Generator<number, string, unknown> {
    yield limit;
    /*[*/if (limit > 1) return "many";
    return "few";/*]*/
}

const counter = count(2);
counter.next();
if (counter.next().value !== "many") throw new Error("count");

export {};
