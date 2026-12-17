from fastapi import APIRouter
from sse_starlette.sse import EventSourceResponse
from ..schemas import LiveStart
from ..services import live

router = APIRouter(tags=["live"])


@router.post("/live/start", response_model=LiveStart)
def start() -> LiveStart:
    return LiveStart(conv_id=live.start_live())


@router.get("/live/{conv_id}/stream")
async def stream(conv_id: int):
    return EventSourceResponse(live.stream(conv_id), ping=10)
