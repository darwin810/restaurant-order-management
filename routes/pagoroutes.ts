import { Router } from "express";
import { postWebhookYape } from "../controllers/pagocontroller";

const router = Router();

router.post("/webhook-yape", postWebhookYape);

export default router;
