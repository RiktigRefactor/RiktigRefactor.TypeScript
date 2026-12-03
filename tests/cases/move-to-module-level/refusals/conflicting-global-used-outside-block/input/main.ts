export {};

function outer(flag: boolean) {
    let inBlock = 0;
    if (flag) {
        function /*|*/parseInt(s: string) {
            return 42;
        }
        inBlock = parseInt("1");
    }
    return inBlock + parseInt("7");
}

if (outer(true) !== 49 || outer(false) !== 7) throw new Error("wrong");
