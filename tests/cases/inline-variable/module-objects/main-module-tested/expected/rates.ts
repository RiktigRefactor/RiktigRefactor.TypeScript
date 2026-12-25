declare const module: any;
declare const require: any;
declare const exports: any;
export const cost = 2 * 3;
exports.extra = 1;
if (require.main === module) throw new Error("not the main module");
