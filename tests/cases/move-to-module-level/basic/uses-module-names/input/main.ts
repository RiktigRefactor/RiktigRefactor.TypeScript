export {};

const factor = 3;
function offset() {
    return 1;
}
interface Box {
    n: number;
}

function outer(n: number) {
    function /*|*/scale(box: Box): number {
        return Math.max(box.n * factor + offset(), 0);
    }
    return scale({ n });
}

if (outer(2) !== 7) throw new Error(String(outer(2)));
