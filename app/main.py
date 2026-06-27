import logging
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.chain_builder import get_assistant_chain
from app.debug import get_corpus_debug_info, get_system_prompt, retrieve_debug_info
from app.models import Consulta, RespuestaAsistente, ConsultaRagDebug
from app.rag_indexer import get_vector_store, index_documents
from app.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description=(
        "API del Asistente Académico Universitario RAG."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready")
def readiness() -> dict[str, Any]:
    checks: dict[str, Any] = {"redis": False, "chroma": False, "ollama": False}

    try:
        import redis

        client = redis.from_url(settings.redis_url)
        client.ping()
        checks["redis"] = True
    except Exception as exc:
        checks["redis_error"] = str(exc)

    try:
        vectorstore = get_vector_store()
        checks["chroma"] = vectorstore._collection.count() > 0
        checks["chroma_chunks"] = vectorstore._collection.count()
    except Exception as exc:
        checks["chroma_error"] = str(exc)

    try:
        import httpx

        response = httpx.get(f"{settings.ollama_base_url}/api/tags", timeout=5.0)
        response.raise_for_status()
        checks["ollama"] = True
        checks["ollama_models"] = [
            model["name"] for model in response.json().get("models", [])
        ]
    except Exception as exc:
        checks["ollama_error"] = str(exc)

    ready = all(checks[key] for key in ("redis", "chroma", "ollama"))
    if not ready:
        raise HTTPException(status_code=503, detail=checks)

    return {"status": "ready", "checks": checks}


@app.get("/debug/system-prompt")
def debug_system_prompt():
    return get_system_prompt()


@app.get("/debug/rag/corpus")
def debug_rag_corpus():
    try:
        return get_corpus_debug_info()
    except Exception as exc:
        logger.exception("Error al obtener corpus RAG")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/debug/rag/retrieve")
def debug_rag_retrieve(body: ConsultaRagDebug):
    try:
        return retrieve_debug_info(body.consulta)
    except Exception as exc:
        logger.exception("Error al recuperar fragmentos RAG")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/preguntar", response_model=RespuestaAsistente)
def preguntar(consulta: Consulta):
    chain = get_assistant_chain()

    try:
        raw: dict = chain.invoke(
            {"input": consulta.pregunta},
            config={"configurable": {"session_id": consulta.session_id}},
        )
    except Exception as exc:
        logger.exception("Error al invocar la cadena LangChain")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    # El modelo debe retornar directamente los campos del esquema
    # Si los metio dentro de alguna llave por error, intentamos extraerlos
    # o validamos que esten en la raiz.
    
    if "respuesta" not in raw and "respuesta" in raw.get("RespuestaAsistente", {}):
        raw = raw["RespuestaAsistente"]

    try:
        respuesta_asistente = RespuestaAsistente(**raw)
    except ValidationError as exc:
        logger.exception("Error de validacion Pydantic al parsear salida del LLM")
        raise HTTPException(
            status_code=422,
            detail={
                "mensaje": (
                    "El LLM devolvió un JSON que no cumple el esquema esperado. "
                    "Reintenta la consulta."
                ),
                "errores": exc.errors(),
                "raw": raw,
            },
        ) from exc

    return JSONResponse(content=respuesta_asistente.model_dump())


@app.post("/admin/reindex")
def reindex_corpus():
    try:
        chunks = index_documents()
    except Exception as exc:
        logger.exception("Error al reindexar documentos")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    get_assistant_chain.cache_clear()
    return {"status": "ok", "chunks_indexados": chunks}
