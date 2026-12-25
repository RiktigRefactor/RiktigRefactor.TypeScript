declare const require: any;
const { load } = { load: require };
const commands = load("./order.js");
for (const name of ["total"]) {
    if (commands[name](new commands.Order(), 3) !== 6) throw new Error("wrong");
}
export {};
