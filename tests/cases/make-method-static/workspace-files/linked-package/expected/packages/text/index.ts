export class Text {
    text = "a";
    static pad(text: Text) {
        return text.text.padStart(4, ".");
    }
}
