import { env } from "./config/env.js";
import { connect, allModels } from "./models/index.js";
import { app } from "./app.js";
await connect(env.MONGODB_URI);
for (const model of allModels) {
  const diff = await model.diffIndexes();
  if (diff.toCreate.length || diff.toDrop.length)
    throw new Error(
      `Index migration required for ${model.modelName}; run npm run db:indexes and inspect differences`,
    );
}
const server = app.listen(env.PORT, () =>
  console.log(JSON.stringify({ event: "api_started", port: env.PORT })),
);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
