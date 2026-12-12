class Page {
    title = "x";
    render(body: string) {
        if (body !== "") {
            return /*[*/`${this.title}
  this stays ${body.replace(/this/g, "that")}`/*]*/;
        }
        return "";
    }
}

const rendered = new Page().render("this");
if (rendered !== "x\n  this stays that") throw new Error(JSON.stringify(rendered));

export {};
