function* numbers(stop: boolean) {
    /*[*/if (stop) return;
    yield 1;/*]*/
}

if ([...numbers(false)].join() !== "1") throw new Error("numbers");

export {};
