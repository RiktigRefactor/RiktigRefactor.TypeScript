const pattern = /[/*[*//*]/*]*/x/;
if (!pattern.test("*x")) throw new Error("wrong");
