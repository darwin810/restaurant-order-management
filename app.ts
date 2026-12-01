import express, { Request, Response } from "express";
import menuroutes from "./routes/menuroutes";

const app = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
    res.send("Sistema funcionando");
});

app.use("/api/menu", menuroutes);

export default app;