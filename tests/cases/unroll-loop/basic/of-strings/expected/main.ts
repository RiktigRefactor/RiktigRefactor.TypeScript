export {};
let text = "";
{
    const word: string = "a";
    text += word + "-";
}
{
    const word: string = 'b';
    text += word + "-";
}
{
    const word: string = "c";
    text += word + "-";
}
if (text !== "a-b-c-") throw new Error(text);
