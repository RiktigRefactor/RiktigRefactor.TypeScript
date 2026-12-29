/*[*/// The type is wrong./*]*/
// @ts-expect-error
const total: string = 4;
if ((total as unknown) !== 4) throw new Error("wrong");
