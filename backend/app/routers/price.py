from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlmodel import Session
from ..config import settings
from ..db import get_session
from ..llm.service import CacheMiss
from ..schemas import PriceBeatResult, ToolStep
from ..services import vision as V

router = APIRouter(tags=["price"])


@router.get("/price/samples")
def samples(s: Session = Depends(get_session)):
    meta = V.list_samples()
    if not meta or not all(V.sample_path(m["id"]).exists() for m in meta):
        meta = V.build_samples(s)
    return [{"id": m["id"], "label": m["label"], "url": m["url"]} for m in meta]


@router.get("/price/samples/{sid}.png")
def sample_png(sid: str):
    p = V.sample_path(sid)
    if "/" in sid or "\\" in sid or not p.exists():
        raise HTTPException(404, "sample not found")
    return FileResponse(p, media_type="image/png")


@router.post("/price/beat", response_model=PriceBeatResult)
async def beat(image: Optional[UploadFile] = File(default=None), sample_id: Optional[str] = Form(default=None),
               s: Session = Depends(get_session)):
    img, key, replayed_from = None, None, None
    if sample_id:
        p = V.sample_path(sample_id)
        if "/" in sample_id or "\\" in sample_id or not p.exists():
            raise HTTPException(404, "unknown sample_id")
        img, key = p.read_bytes(), sample_id
    elif image is not None:
        img = await image.read()
        if not img:
            raise HTTPException(400, "empty image")
        key = V.upload_key(img)
    else:
        raise HTTPException(400, "provide image or sample_id")
    try:
        return await V.beat(img, key)
    except Exception as e:
        # DEMO_MODE (or any failure) -> nearest cached sample result, clearly labelled. Never a 500.
        near = V.nearest_sample(img) if not sample_id or key != sample_id else sample_id
        if near:
            try:
                near_img = V.sample_path(near).read_bytes()
                r = await V.beat(near_img, near)
                note = ("Demo mode: uploaded screenshots cannot be analysed offline, showing the cached result of the closest "
                        f"sample ({near})." if sample_id is None else f"Replayed after error: {type(e).__name__}")
                r.source = "stub"
                r.tool_trace = [ToolStep(tool="demo_notice", input={}, output={"note": note}), *r.tool_trace]
                return r
            except Exception:
                pass
        raise HTTPException(503, "price-beat unavailable (no cached result and model not reachable)")
