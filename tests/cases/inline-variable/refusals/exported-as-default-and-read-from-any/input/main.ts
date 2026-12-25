declare const require: any;
const { load } = { load: require };
const config = load("./config.js");
if (config.default !== 2) throw new Error("wrong");
export {};
