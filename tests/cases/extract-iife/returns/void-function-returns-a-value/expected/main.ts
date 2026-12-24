const note: (text: string) => void = (text) => `noted ${text}`;

function record(text: string): void {
    return ((text: string): void => {
        return note(text);
    })(text);
}

const seen: unknown = (record as (text: string) => unknown)("a");
if (seen !== "noted a") throw new Error(String(seen));

export {};
