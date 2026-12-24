export let count = 0;

function twice(exports: number) {
    return exports * 2;
}

function next() {
    const size = /*|*/twice(4);
    count++;
    return size + count;
}

if (next() !== 9) throw new Error("next");
