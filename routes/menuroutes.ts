import { Router } from "express";
import { uploadImagen } from "../middlewares/upload";
import { getMenu, postCategoria, getCategorias, putCategoria, patchEstadoCategoria, postProducto, getProductosAdmin, putProducto, patchDisponibilidadProducto, patchImagenProducto, postSubirImagenMenu, postIngrediente, getIngredientes, postProductoIngrediente, getProductoIngredientes, getMenuIA } from "../controllers/menucontroller";

const router = Router();

router.get("/", getMenu);
router.post("/", postCategoria);
router.get("/categorias", getCategorias);
router.put("/categorias/:id", putCategoria);
router.patch("/categorias/:id/estado", patchEstadoCategoria);
router.post("/imagenes", uploadImagen, postSubirImagenMenu);
router.post("/productos", postProducto);
router.get("/productos", getProductosAdmin);
router.put("/productos/:id", putProducto);
router.patch("/productos/:id/estado", patchDisponibilidadProducto);
router.patch("/productos/:id/imagen", uploadImagen, patchImagenProducto);
router.post("/ingredientes", postIngrediente);
router.get("/ingredientes", getIngredientes);
router.post("/productos/:id/ingredientes", postProductoIngrediente);
router.get("/productos/:id/ingredientes", getProductoIngredientes);
router.get("/ia", getMenuIA);

export default router;