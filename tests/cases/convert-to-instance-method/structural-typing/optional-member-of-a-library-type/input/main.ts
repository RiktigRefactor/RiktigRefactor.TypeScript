class Listener {
    passive = false;
}
function /*|*/once(listener: Listener) {
    return listener.passive;
}
const target = new EventTarget();
let calls = 0;
const listener = new Listener();
target.addEventListener("x", () => calls++, listener as object);
target.dispatchEvent(new Event("x"));
target.dispatchEvent(new Event("x"));
if (calls !== 2 || once(listener)) throw new Error();
