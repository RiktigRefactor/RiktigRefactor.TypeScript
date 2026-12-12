class Button {
    label = "ok";
    onClick = (times: number) => {
        return Button.#describe(this, times);
    };

    static #describe(self: Button, times: number): string {
        return self.label.repeat(times);
    }
}

if (new Button().onClick(2) !== "okok") throw new Error("onClick");

export {};
