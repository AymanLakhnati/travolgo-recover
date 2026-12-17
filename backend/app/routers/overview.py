from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..db import get_session
from ..schemas import CostSummary, Overview
from ..services import overview as svc

router = APIRouter(tags=["overview"])


@router.get("/overview", response_model=Overview)
def overview(session: Session = Depends(get_session)) -> Overview:
    return svc.build_overview(session)


@router.get("/costs", response_model=CostSummary)
def costs(session: Session = Depends(get_session)) -> CostSummary:
    return svc.cost_summary(session)
