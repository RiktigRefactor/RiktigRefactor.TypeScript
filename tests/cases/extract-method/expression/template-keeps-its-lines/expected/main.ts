class Page {
    title = "x";
    render(body: string) {
        if (body !== "") {
            return Page.#banner(this, body);
        }
        return "";
    }

    static #banner(self: Page, body: string): string {
        return `${self.title}
  this stays ${body.replace(/this/g, "that")}`;
    }
}

const rendered = new Page().render("this");
if (rendered !== "x\n  this stays that") throw new Error(JSON.stringify(rendered));

export {};
