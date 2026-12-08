import { Router, type IRouter } from "express";
import healthRouter from "./health";
import mosquesRouter from "./mosques";
import sessionsRouter from "./sessions";
import surplusRouter from "./surplus";
import impactRouter from "./impact";
import authRouter from "./auth";
import adminRouter from "./admin";
import { loadUser } from "../lib/auth";

const router: IRouter = Router();

router.use(loadUser);
router.use(healthRouter);
router.use(mosquesRouter);
router.use(sessionsRouter);
router.use(surplusRouter);
router.use(impactRouter);
router.use(authRouter);
router.use(adminRouter);

export default router;
