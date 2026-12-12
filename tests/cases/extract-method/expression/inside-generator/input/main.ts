export function* squares(limit: number) {
    for (let n = 1; n <= limit; n++) {
        yield /*[*/n * n/*]*/;
    }
}

if ([...squares(3)].join() !== "1,4,9") throw new Error("squares");
