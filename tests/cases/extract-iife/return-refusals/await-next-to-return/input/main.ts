async function load(): Promise<number> {
    /*[*/await undefined;
    return 1;/*]*/
}

async function main() {
    if ((await load()) !== 1) throw new Error("load");
}

void main();

export {};
