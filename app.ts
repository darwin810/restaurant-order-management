import express, { NextFunction, Request, Response } from "express";
import menuroutes from "./routes/menuroutes";
import mesaRoutes from "./routes/mesaroutes";
import pedidoRoutes from "./routes/pedidoroutes";
import pagoRoutes from "./routes/pagoroutes";
import iaRoutes from "./routes/iaroutes";
import cuponRoutes from "./routes/cuponroutes";
import authRoutes from "./routes/authroutes";

const app = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
    res.send("Sistema funcionando");
});

app.use("/api/menu", menuroutes);
app.use("/api/mesas", mesaRoutes);
app.use("/api/pedidos", pedidoRoutes);
app.use("/api/pagos", pagoRoutes);
app.use("/api/ia", iaRoutes);
app.use("/api/cupones", cuponRoutes);
app.use("/api/auth", authRoutes);

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
        return res.status(400).json({ error: "JSON inválido en el cuerpo de la petición" });
    }
    if (err?.name === "MulterError") {
        const msg =
            err.code === "LIMIT_FILE_SIZE"
                ? "La imagen supera el tamaño máximo permitido (5 MB)"
                : err.message;
        return res.status(400).json({ error: msg });
    }
    if (err instanceof Error && err.message.startsWith("Formato no soportado")) {
        return res.status(400).json({ error: err.message });
    }
    return next(err);
});

export default app;