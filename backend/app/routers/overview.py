from fastapi import APIRouter, Depends, Query
from sqlmodel import Session
from ..db import get_session
from ..schemas import CostSummary, Overview
from ..services import overview as svc
from ..services.datasets import DATASET_PATTERN, DEFAULT_DATASET

router = APIRouter(tags=["overview"])


@router.get("/overview", response_model=Overview)
def overview(dataset: str = Query(DEFAULT_DATASET, pattern=DATASET_PATTERN), session: Session = Depends(get_session)) -> Overview:
    return svc.build_overview(session, dataset)


@router.get("/costs", response_model=CostSummary)
def costs(session: Session = Depends(get_session)) -> CostSummary:
    return svc.cost_summary(session)
