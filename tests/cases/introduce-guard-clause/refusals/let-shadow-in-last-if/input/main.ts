export {};

function f(x: number) {
    /*|*/if (x > 0) {
        let x = 2;
        x++;
    }
}

f(1);
