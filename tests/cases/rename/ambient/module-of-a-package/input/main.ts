import { slugify } from "slug-lib";
if (slugify("Hello World") !== "hello-world") throw new Error();
