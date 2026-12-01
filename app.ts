import express, { Request, Response } from "express";
import menuroutes from "./routes/menuroutes";
import mesaRoutes from "./routes/mesaroutes";

const app = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
    res.send("Sistema funcionando");
});

app.use("/api/menu", menuroutes);
app.use("/api/mesas", mesaRoutes)

export default app;