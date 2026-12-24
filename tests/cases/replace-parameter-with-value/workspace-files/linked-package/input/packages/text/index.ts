export function pad(text: string, /*|*/width: number) {
    return text.padStart(width, ".");
}
export const title = pad("a", 4);
