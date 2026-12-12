class Button {
    label = "ok";
    onClick = (times: number) => {
        return /*[*/this.label.repeat(times)/*]*/;
    };
}

if (new Button().onClick(2) !== "okok") throw new Error("onClick");

export {};
