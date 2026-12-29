let count = 0;
const next = () => ++count;
/*[*//* counts *//*]*/ next();
if (count !== 1) throw new Error("wrong");
