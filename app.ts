import express, { NextFunction, Request, Response } from "express";
import menuroutes from "./routes/menuroutes";
import mesaRoutes from "./routes/mesaroutes";
import pedidoRoutes from "./routes/pedidoroutes";

const app = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
    res.send("Sistema funcionando");
});

app.use("/api/menu", menuroutes);
app.use("/api/mesas", mesaRoutes);
app.use("/api/pedidos", pedidoRoutes);

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
        return res.status(400).json({ error: "JSON inválido en el cuerpo de la petición" });
    }
    return next(err);
});

export default app;