export {
  updateProfileSchema,
  type UpdateProfileInput,
} from "./auth.js";

export {
  createProjectSchema,
  updateProjectSchema,
  geocodeSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
  type GeocodeInput,
} from "./project.js";

export {
  saveSceneSchema,
  autosaveSceneSchema,
  rollbackSchema,
  loadSceneSchema,
  versionHistorySchema,
  type SaveSceneInput,
  type AutosaveSceneInput,
  type RollbackInput,
  type LoadSceneInput,
  type VersionHistoryInput,
} from "./scene.js";

export {
  createProductSchema,
  updateProductSchema,
  listProductsSchema,
  findSimilarSchema,
  findCheaperAlternativesSchema,
  type CreateProductInput,
  type UpdateProductInput,
  type ListProductsInput,
  type FindSimilarInput,
  type FindCheaperAlternativesInput,
} from "./product.js";

export {
  getUploadUrlSchema,
  confirmUploadSchema,
  updateMetadataSchema,
  type GetUploadUrlInput,
  type ConfirmUploadInput,
  type UpdateMetadataInput,
} from "./model.js";

export {
  enqueueJobSchema,
  listJobsSchema,
  type EnqueueJobInput,
  type ListJobsInput,
} from "./asset.js";

export {
  addToCartSchema,
  updateQuantitySchema,
  removeFromCartSchema,
  addFromSceneSchema,
  checkoutSchema,
  fitCheckSchema,
  type AddToCartInput,
  type UpdateQuantityInput,
  type RemoveFromCartInput,
  type AddFromSceneInput,
  type CheckoutInput,
  type FitCheckInput,
} from "./cart.js";

export {
  mapSkuSchema,
  type MapSkuInput,
} from "./vendor.js";

export {
  searchProductsSchema,
  suggestSchema,
  type SearchProductsInput,
  type SuggestInput,
} from "./search.js";

export {
  trackEventSchema,
  getShareStatsSchema,
  type TrackEventInput,
  type GetShareStatsInput,
} from "./share.js";

export {
  createSessionSchema,
  joinSessionSchema,
  updateRoleSchema,
  type CreateSessionInput,
  type JoinSessionInput,
  type UpdateRoleInput,
} from "./collab.js";

export {
  chatSchema,
  getHistorySchema,
  clearHistorySchema,
  type ChatInput,
  type GetHistoryInput,
  type ClearHistoryInput,
} from "./assistant.js";

export {
  paginationSchema,
  idSchema,
  type PaginationInput,
  type IdInput,
} from "./common.js";
