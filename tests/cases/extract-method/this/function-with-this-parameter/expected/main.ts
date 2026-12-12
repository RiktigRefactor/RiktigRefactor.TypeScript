interface Counter {
    count: number;
}

function bump(this: Counter, step: number) {
    return bumped(this, step);
}

function bumped(self: Counter, step: number): number {
    return self.count + step;
}

if (bump.call({ count: 2 }, 3) !== 5) throw new Error("bump");

export {};
