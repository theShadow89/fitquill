from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response

from app.config import settings
from app.schemas.fit import FitDocument
from app.services.fit_encoder import encode_fit
from app.services.fit_parser import parse_fit_bytes

router = APIRouter(prefix="/api/fit", tags=["fit"])


@router.post("/parse", response_model=FitDocument)
async def parse(file: UploadFile = File(...)) -> FitDocument:
    blob = await file.read()
    if len(blob) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="file too large")
    try:
        return parse_fit_bytes(blob)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"invalid fit file: {exc}") from exc


@router.post("/encode")
async def encode(doc: FitDocument) -> Response:
    try:
        blob = encode_fit(doc)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"encode failed: {exc}") from exc
    return Response(
        content=blob,
        media_type="application/octet-stream",
        headers={"Content-Disposition": 'attachment; filename="activity.fit"'},
    )
