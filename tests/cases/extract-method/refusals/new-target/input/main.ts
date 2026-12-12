export function Maker(this: unknown) {
    return { constructed: /*[*/new.target !== undefined/*]*/ };
}

if (Maker.call(undefined).constructed) throw new Error("called");
if (!Reflect.construct(Maker, []).constructed) throw new Error("constructed");
