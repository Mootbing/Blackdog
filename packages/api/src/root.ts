import { router } from "./trpc.js";
import { authRouter } from "./routers/auth.js";
import { projectRouter } from "./routers/project.js";
import { sceneRouter } from "./routers/scene.js";
import { productRouter } from "./routers/product.js";
import { modelRouter } from "./routers/model.js";
import { assetRouter } from "./routers/asset.js";
import { cartRouter } from "./routers/cart.js";
import { vendorRouter } from "./routers/vendor.js";
import { searchRouter } from "./routers/search.js";
import { shareRouter } from "./routers/share.js";
import { collabRouter } from "./routers/collab.js";
import { materialsRouter } from "./routers/materials.js";
import { lightingRouter } from "./routers/lighting.js";
import { assistantRouter } from "./routers/assistant.js";

export const appRouter = router({
  auth: authRouter,
  project: projectRouter,
  scene: sceneRouter,
  product: productRouter,
  model: modelRouter,
  asset: assetRouter,
  cart: cartRouter,
  vendor: vendorRouter,
  search: searchRouter,
  share: shareRouter,
  collab: collabRouter,
  materials: materialsRouter,
  lighting: lightingRouter,
  assistant: assistantRouter,
});

export type AppRouter = typeof appRouter;
