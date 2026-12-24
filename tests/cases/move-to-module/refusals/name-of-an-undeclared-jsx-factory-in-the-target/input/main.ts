(globalThis as any).React = { createElement: (tag: string) => "element:" + tag };

const { view } = await import("./view.js");

if (view() !== "element:b18") throw new Error("view");
