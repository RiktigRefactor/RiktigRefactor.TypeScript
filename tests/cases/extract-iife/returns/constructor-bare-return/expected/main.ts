class Counter {
    count = 0;
    constructor(start: number) {
        ((start: number): void => {
            if (start < 0) return;
            this.count = start;
        })(start);
    }
}

if (new Counter(-1).count !== 0 || new Counter(3).count !== 3) throw new Error("count");

export {};
