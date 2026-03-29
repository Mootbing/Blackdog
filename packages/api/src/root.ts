import { router } from "./trpc";
import { authRouter } from "./routers/auth";
import { projectRouter } from "./routers/project";
import { sceneRouter } from "./routers/scene";
import { productRouter } from "./routers/product";
import { modelRouter } from "./routers/model";
import { assetRouter } from "./routers/asset";
import { cartRouter } from "./routers/cart";
import { vendorRouter } from "./routers/vendor";
import { searchRouter } from "./routers/search";
import { shareRouter } from "./routers/share";
import { collabRouter } from "./routers/collab";
import { materialsRouter } from "./routers/materials";
import { lightingRouter } from "./routers/lighting";
import { assistantRouter } from "./routers/assistant";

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
