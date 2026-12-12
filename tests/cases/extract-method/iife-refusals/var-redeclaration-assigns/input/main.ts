const readers: (() => string)[] = [];

function remember() {
    var status = "draft";
    /*[*/readers.push(() => status);/*]*/
    var status = "sent";
    return readers[0]();
}

if (remember() !== "sent") throw new Error(remember());

export {};
