from typing import List, Optional
from pydantic import BaseModel, Field


class Consulta(BaseModel):
    pregunta: str
    session_id: str


class Fuente(BaseModel):
    documento: str
    fragmento: str


class RespuestaAsistente(BaseModel):
    respuesta: str = Field(description="La respuesta generada por el asistente basándose en los documentos.")
    fuentes: List[Fuente] = Field(description="La lista de fuentes documentales utilizadas para generar la respuesta.")


class ConsultaRagDebug(BaseModel):
    consulta: str
