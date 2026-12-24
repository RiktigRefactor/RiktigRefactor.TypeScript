function make() {
    const /*|*/early = limit;
    const first = early;
    return () => [first, early];
}

const read = make();
export const limit: number = 10;
if (read()[1] === limit) throw new Error("early");
