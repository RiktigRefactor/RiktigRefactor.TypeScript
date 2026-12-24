const seen: unknown[] = [];
for (let i = 0; i < 2; i++) {
    const /*|*/before = after;
    var after: number | undefined = i;
    seen.push(before, after);
}
if (seen[0] !== undefined || seen[1] !== 0 || seen[2] !== 0 || seen[3] !== 1) throw new Error(seen.join());
