export function add(log: string[]) {
    const count = log.length // before;
    /*[*/log.push("a")/*]*/
    return count + log.length
}

if (add([]) !== 1) throw new Error("add")
