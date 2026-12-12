function count(limit: number) {
    let total = 0;
    for (let n = 1; /*[*/n <= limit/*]*/; n++) {
        total += n;
    }
    return total;
}

if (count(3) !== 6) throw new Error("count");
