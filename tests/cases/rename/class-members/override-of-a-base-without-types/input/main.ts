import { View } from "untyped-view";
class Page extends View {
    /*|*/render() {
        return "page";
    }
}
if (new Page().show() !== "<page>") throw new Error();
