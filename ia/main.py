from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Literal
from openai import RateLimitError, APIConnectionError, APIError
from chatbot import responder

app = FastAPI(
    title="Restaurante Inteligente IA",
    description="API del asistente inteligente del restaurante",
    version="1.0.0"
)
    

class MensajeHistorial(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class Mensaje(BaseModel):
    mensaje: str = Field(min_length=1, max_length=1000)

    historial: list[MensajeHistorial] = Field(
        default_factory=list,
        max_length=20
    )


@app.get("/")
def inicio():
    return {
        "mensaje": "API del restaurante funcionando",
        "estado": "activo"
    }


@app.post(
    "/chat",
    responses={
        429: {"description": "Límite de peticiones"},
        502: {"description": "Error del proveedor de IA"},
        503: {"description": "Servicio no disponible"}
    }
)
def chat(datos: Mensaje):

    mensaje = datos.mensaje.strip()

    if not mensaje:
        raise HTTPException(422, "El mensaje no puede estar vacío.")

    historial = [m.model_dump() for m in datos.historial]

    # Posteriormente obtendremos el menú desde el servidor.
    menu = None

    try:
        respuesta = responder(mensaje, historial, menu)

    except RateLimitError:
        raise HTTPException(
            429, "Límite de peticiones alcanzado."
        )

    except APIConnectionError:
        raise HTTPException(
            503, "No hay conexión con la IA."
        )

    except APIError:
        raise HTTPException(
            502, "IA temporalmente no disponible."
        )

    historial.append({
        "role": "user",
        "content": mensaje
    })

    historial.append({
        "role": "assistant",
        "content": respuesta
    })

    return {
        "respuesta": respuesta,
        "historial": historial[-20:]
    }