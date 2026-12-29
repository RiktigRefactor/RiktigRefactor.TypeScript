const total = 4;
const text = `// ${total } /* euros */`;
if (text !== "// 4 /* euros */") throw new Error("wrong");
