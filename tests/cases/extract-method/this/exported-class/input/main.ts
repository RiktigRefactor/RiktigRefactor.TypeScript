export class Counter {
    value = 1;
    add(step: number) {
        /*[*/this.value += step;
        this.value *= 2;/*]*/
        return this.value;
    }
}

if (new Counter().add(1) !== 4) throw new Error("add");
