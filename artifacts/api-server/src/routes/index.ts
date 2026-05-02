import { Router, type IRouter } from "express";
import healthRouter from "./health";
import propertiesRouter from "./properties";
import keywordsRouter from "./keywords";
import searchProfilesRouter from "./searchProfiles";

const router: IRouter = Router();

router.use(healthRouter);
router.use(propertiesRouter);
router.use(keywordsRouter);
router.use(searchProfilesRouter);

export default router;
