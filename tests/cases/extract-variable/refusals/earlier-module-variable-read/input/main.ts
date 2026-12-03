let level = 1;
function raise() {
    level = 10;
    return 1;
}

const total = level + /*[*/raise()/*]*/;

if (total !== 2) throw new Error("total " + total);
export {};
