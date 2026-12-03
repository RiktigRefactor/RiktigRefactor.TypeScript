export {};

function outer(value: number) {
    function /*|*/double(n: number) {
        return n * 2;
    }
    return double(value);
}

if (outer(4) !== 8) throw new Error(String(outer(4)));
