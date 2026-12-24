const seen: (() => number)[] = [];
for (var item of [1, 2]) {
    const /*|*/copy = item;
    seen.push(() => copy);
}
if (seen[0]() !== 1 || seen[1]() !== 2) throw new Error("seen");
