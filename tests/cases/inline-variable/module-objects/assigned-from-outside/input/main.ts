declare const process: { exitCode: number };
const path: string = "./rates.js";
void import(path).then(({ default: rates }) => {
    for (const [name, value] of Object.entries({ ["ra" + "te"]: 5 })) rates[name] = value;
    if (rates.cost() !== 15) process.exitCode = 1;
});
export {};
