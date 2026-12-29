function widest(rows: string[]): string {
    // sort them
    const ordered = [...rows].sort((a, b) => a.length - b.length);
    return ordered[ordered.length - 1]; // Ties keep their order,
                                        // so it is the last one.
}
if (widest(["a", "ccc", "bb"]) !== "ccc") throw new Error("wrong");
