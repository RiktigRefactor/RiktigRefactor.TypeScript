export {};

function firstEven(values: number[]) {
    let found = -1;
    for (const value of values) {
        if (value % 2 === 0) {
            found = value;
        } else {
            found = -1;
        }
        return /*|*/found;
    }
    return -2;
}

if (firstEven([2, 3]) !== 2 || firstEven([3, 2]) !== -1 || firstEven([]) !== -2) throw new Error("wrong");
