export {};

function run() {
    let sink: number;
    const writer = () => {
        sink = 2;
    };
    /*|*/sink = 1;
    writer();
    return 1;
}

if (run() !== 1) throw new Error("run");
