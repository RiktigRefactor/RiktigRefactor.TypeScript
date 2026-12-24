const load = async () => import("./steps.js");
void load().then((steps) => {
    if (steps.first !== 1) throw new Error();
});
