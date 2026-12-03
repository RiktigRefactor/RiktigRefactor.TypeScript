export {};

const out: string[] = [];
function walk(rows: number[][]) {
    for (const row of rows) {
        if (!(row.length > 0)) {
            continue;
        }
        for (const cell of row) {
            if (cell > 1) {
                out.push(String(cell));
            }
        }
    }
}

walk([[1, 2], [], [3]]);
if (out.join(",") !== "2,3") throw new Error(out.join(","));
