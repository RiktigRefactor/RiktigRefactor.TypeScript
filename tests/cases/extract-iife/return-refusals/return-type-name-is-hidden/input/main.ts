type Id = number;

function next(): Id {
    type Id = string;
    const text: Id = "1";
    /*[*/return text.length;/*]*/
}

if (next() !== 1) throw new Error("next");

export {};
