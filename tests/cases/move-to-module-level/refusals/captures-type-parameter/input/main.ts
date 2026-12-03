export {};

function outer<T>(value: T) {
    function /*|*/wrap(): T[] {
        return [];
    }
    return wrap().concat(value);
}

if (outer(1).length !== 1) throw new Error("wrong");
