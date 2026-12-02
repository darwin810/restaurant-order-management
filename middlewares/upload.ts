import multer from "multer";

const TIPOS_IMAGEN_PERMITIDOS = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/avif",
    "image/gif",
]);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
    },
    fileFilter: (_req, file, cb) => {
        if (!TIPOS_IMAGEN_PERMITIDOS.has(file.mimetype)) {
            return cb(new Error("Formato no soportado. Usa JPG, PNG, WEBP, AVIF o GIF"));
        }
        cb(null, true);
    },
});

export const uploadImagen = upload.single("imagen");
