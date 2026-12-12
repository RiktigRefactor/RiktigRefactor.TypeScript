export function add(log: string[]) {
    const count = log.length // before;
    ;((log: string[]): void => {
        log.push("a")
    })(log);
    return count + log.length
}

if (add([]) !== 1) throw new Error("add")
