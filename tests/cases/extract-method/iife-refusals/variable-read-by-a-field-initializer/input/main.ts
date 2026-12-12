function latest() {
    let version = 1;
    class Snapshot {
        taken = version;
    }
    let seen = 0;
    /*[*/version = 5;
    seen = new Snapshot().taken;/*]*/
    return seen + version;
}

if (latest() !== 10) throw new Error(String(latest()));

export {};
