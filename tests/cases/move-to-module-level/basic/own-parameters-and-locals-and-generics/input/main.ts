export {};

function outer(items: number[]) {
    function /*|*/first<T>(list: T[], fallback: T): T {
        const head = list[0];
        function pick(candidate: T | undefined): T {
            return candidate === undefined ? fallback : candidate;
        }
        return pick(head);
    }
    return first(items, -1);
}

if (outer([]) !== -1 || outer([7]) !== 7) throw new Error("wrong");
