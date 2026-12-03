export {};

const shipped: number[] = [];
for (const id of [1, 2, 3, 4]) {
    if (!(id % 2 === 0)) {
        continue;
    }
    shipped.push(id);
}

if (shipped.join(",") !== "2,4") throw new Error(shipped.join(","));
