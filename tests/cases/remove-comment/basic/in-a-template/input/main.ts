const total = 4;
const text = `// ${total /*[*//* cents *//*]*/} /* euros */`;
if (text !== "// 4 /* euros */") throw new Error("wrong");
