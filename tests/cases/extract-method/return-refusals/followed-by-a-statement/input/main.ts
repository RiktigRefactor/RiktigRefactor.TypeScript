export const log: string[] = [];

function sign(value: number): string {
    /*[*/if (value < 0) return "negative";/*]*/
    return "non-negative";
}

if (sign(1) !== "non-negative") throw new Error("sign");
