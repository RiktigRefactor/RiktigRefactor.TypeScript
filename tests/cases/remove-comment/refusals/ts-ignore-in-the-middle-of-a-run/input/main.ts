/*[*/// The type is wrong.
// @ts-ignore
// The value is right./*]*/
const total: string = 4;
if ((total as unknown) !== 4) throw new Error("wrong");
