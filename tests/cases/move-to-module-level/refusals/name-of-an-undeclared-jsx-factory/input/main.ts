(globalThis as any).React = { createElement: (tag: string) => "element:" + tag };

const { bold, version } = await import("./view.js");

if (bold() + version() !== "element:b18") throw new Error("view");
