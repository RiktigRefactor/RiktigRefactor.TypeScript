export class View {
    show() {
        return `<${this.render()}>`;
    }
    render() {
        return "empty";
    }
}
