let created = 0;
function make() {
    created++;
    return created;
}
class Holder {
    id = /*[*/make()/*]*/;
}

new Holder();
new Holder();

if (created !== 2) throw new Error("field");
export {};
