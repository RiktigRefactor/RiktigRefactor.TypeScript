function widest(rows: string[]): string {
    /*[*/// get the rows
    // and sort them/*]*/

    // sort rows by length
    const ordered = [...rows].sort((a, b) => a.length - b.length);
    return ordered[ordered.length - 1]; // last one
}
if (widest(["a", "ccc", "bb"]) !== "ccc") throw new Error("wrong");
