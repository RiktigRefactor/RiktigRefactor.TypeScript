export {};

class Counter {
    total(values: number[]) {
        function /*|*/sum(list: number[]) {
            let result = 0;
            for (const v of list) result += v;
            return result;
        }
        return sum(values);
    }
}

if (new Counter().total([1, 2, 3]) !== 6) throw new Error("wrong");
