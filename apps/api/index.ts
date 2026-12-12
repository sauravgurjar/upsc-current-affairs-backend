import { server } from "./server.js";
import { env, log } from "../../packages/config/index.js";
const app = await server();
await app.listen(env.PORT, "0.0.0.0");
log.info({ port: env.PORT }, "API ready");
