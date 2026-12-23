async function maker() {
    /*[*/return () => 1;/*]*/
}

async function main() {
    if ((await maker())() !== 1) throw new Error("maker");
}

void main();

export {};
