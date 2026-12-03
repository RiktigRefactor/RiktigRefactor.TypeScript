const { /*[*/"a"/*]*/: renamed } = { a: 1 };

if (renamed !== 1) throw new Error("renamed");
export {};
