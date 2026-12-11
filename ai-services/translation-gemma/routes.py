from fastapi import APIRouter, HTTPException
import config
from logs import add, get, clear
from metrics import get as get_metrics, record
from schemas import TranslateRequest
from translator import translator, TranslationInputError

router = APIRouter()


@router.get("/health")
def health():
    return {"status": "ok" if translator.ready else "loading", "ready": translator.ready,
            "service": config.SERVICE_NAME, "provider": config.PROVIDER, "model": config.MODEL_ID,
            "precision": translator.precision, "device": translator.device,
            "configured_workers": 1, "loaded_workers": int(translator.ready),
            "pool_load_seconds": translator.load_seconds, "memory": translator.memory()}


@router.get("/config")
def settings():
    return {"service": config.SERVICE_NAME, "provider": config.PROVIDER, "model": config.MODEL_ID,
            "precision": translator.precision, "device": translator.device,
            "host": config.HOST, "port": config.PORT, "configured_workers": 1,
            "max_new_tokens": config.MAX_NEW_TOKENS, "max_input_tokens": config.MAX_INPUT_TOKENS,
            "num_beams": 1, "local_files_only": config.LOCAL_FILES_ONLY,
            "quantization": {"bits": 4, "type": "nf4", "double_quant": True},
            "available_cpu_threads": 0, "threads_per_worker": 0, "openvino_config": {}}


@router.get("/metrics")
def metrics():
    return get_metrics()


@router.post("/translate")
def translate(request: TranslateRequest):
    context = dict(session_id=request.session_id, session_name=request.session_name,
                   run_id=request.run_id, sequence=request.chunk_sequence)
    if not translator.ready:
        raise HTTPException(503, "Translation model is not ready")
    try:
        result = translator.translate(request.text, request.source_language, request.target_languages)
        record(result["processing_ms"])
        add("Translation", "INFO", "TranslateGemma translation completed", **context,
            duration_ms=result["processing_ms"], metadata={"sourceLanguage": request.source_language,
            "targetLanguages": request.target_languages, "batchSize": result["batch_size"],
            "queueMs": result["queue_ms"], "memory": result["memory"]})
        return result
    except TranslationInputError as error:
        raise HTTPException(422, str(error)) from error
    except Exception as error:
        add("Translation", "ERROR", str(error), **context)
        if "out of memory" in str(error).lower():
            device = "GPU" if translator.uses_cuda else "CPU"
            raise HTTPException(503, f"Insufficient {device} memory for TranslateGemma alongside other services") from error
        raise HTTPException(503, str(error)) from error


@router.get("/logs")
def logs():
    return {"success": True, "data": get()}


@router.delete("/logs")
def clear_logs():
    return {"success": True, "data": {"removed_entries": clear()}}
