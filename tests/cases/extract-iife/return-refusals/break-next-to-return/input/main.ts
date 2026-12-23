function find(limit: number): number {
    for (;;) {
        /*[*/if (limit > 0) return limit;
        break;/*]*/
    }
    return 0;
}

if (find(0) !== 0) throw new Error("find");

export {};
