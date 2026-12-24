// Resolves modules as a bundler for another platform does.
import { registerHooks } from "node:module";
registerHooks({
    resolve(specifier, context, next) {
        return next(specifier === "./button" ? "./button.ios.js" : specifier, context);
    },
});
