import { Router, type IRouter } from "express";
import healthRouter from "./health";
import propertiesRouter from "./properties";
import keywordsRouter from "./keywords";
import searchProfilesRouter from "./searchProfiles";
import propertySearchRouter from "./property-search";
import aiSearchRouter from "./ai-search";

const router: IRouter = Router();

router.use(healthRouter);
router.use(propertiesRouter);
router.use(keywordsRouter);
router.use(searchProfilesRouter);
router.use(propertySearchRouter);
router.use(aiSearchRouter);

export default router;
