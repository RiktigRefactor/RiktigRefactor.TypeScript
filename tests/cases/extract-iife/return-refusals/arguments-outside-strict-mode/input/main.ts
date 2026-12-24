var kept: IArguments = undefined!;

function run(value: number) {
    kept = arguments;
    /*[*/value = 2;
    return value;/*]*/
}

if (run(1) !== 2 || kept.length !== 1) throw new Error("run");
