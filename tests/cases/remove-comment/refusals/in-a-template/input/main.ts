const text = `
/*[*/// not a comment/*]*/
`;
if (text.length !== 18) throw new Error("wrong");
