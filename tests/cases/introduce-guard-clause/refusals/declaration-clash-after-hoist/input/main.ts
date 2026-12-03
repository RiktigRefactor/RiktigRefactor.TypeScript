export {};

function f(n: number) {
    /*|*/if (n < 0) {
        return -1;
    } else {
        const x = n * 2;
        if (x > 100) return 100;
    }
    const x = "later";
    return x.length;
}

if (f(-5) !== -1 || f(1) !== 5) throw new Error("wrong");
