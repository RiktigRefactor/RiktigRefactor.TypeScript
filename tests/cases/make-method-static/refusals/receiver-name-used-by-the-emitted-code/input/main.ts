export let count = 0;

class Counter {
    step = 2;
    /*|*/advance() {
        count++;
        return this.step;
    }
}

if (new Counter().advance() + count !== 3) throw new Error("advance");
