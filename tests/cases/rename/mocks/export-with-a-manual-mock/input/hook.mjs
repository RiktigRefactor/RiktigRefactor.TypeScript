// Loads the manual mock in place of the module, as Jest and Vitest do.
import { registerHooks } from "node:module";
registerHooks({
    resolve(specifier, context, next) {
        return next(specifier === "./rates.js" ? "./__mocks__/rates.js" : specifier, context);
    },
});
