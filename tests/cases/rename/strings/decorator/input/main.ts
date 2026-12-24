const columns: string[] = [];
function column(_: undefined, { name }: ClassFieldDecoratorContext) {
    columns.push(String(name));
}
export class User {
    @column
    /*|*/email = "";
}
if (columns.join() !== "email") throw new Error();
