import "dotenv/config";
import { v2 as cloudinary } from "cloudinary";

if (
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
) {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        secure: true,
    });
} else {
    cloudinary.config({ secure: true });
}

export interface ResultadoUploadCloudinary {
    imagen_url: string;
    public_id: string;
}

export function subirImagenACloudinary(
    buffer: Buffer,
    folder = "restaurante-inte/platos"
): Promise<ResultadoUploadCloudinary> {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: "image",
                transformation: [
                    {
                        width: 1000,
                        height: 750,
                        crop: "limit",
                        quality: "auto",
                        fetch_format: "auto",
                    },
                ],
            },
            (error, result) => {
                if (error || !result) {
                    return reject(error || new Error("No se obtuvo respuesta de Cloudinary"));
                }
                resolve({
                    imagen_url: result.secure_url,
                    public_id: result.public_id,
                });
            }
        );

        stream.end(buffer);
    });
}

export default cloudinary;
