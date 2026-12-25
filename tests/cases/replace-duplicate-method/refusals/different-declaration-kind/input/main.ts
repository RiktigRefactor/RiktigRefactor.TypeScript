export {};

function first(n: number) {
    const all: (() => number)[] = [];
    for (let i = 0; i < n; i++) all.push(() => i);
    return all.map((get) => get()).join();
}

function /*|*/second(n: number) {
    const all: (() => number)[] = [];
    for (var i = 0; i < n; i++) all.push(() => i);
    return all.map((get) => get()).join();
}

if (first(2) !== "0,1" || second(2) !== "2,2") throw new Error("wrong");
