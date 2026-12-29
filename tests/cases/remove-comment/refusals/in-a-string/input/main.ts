const text = "/*[*/// not a comment/*]*/";
if (text.length !== 16) throw new Error("wrong");
