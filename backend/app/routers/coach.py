import json
from fastapi import APIRouter, Depends
from sqlmodel import Session, select
from ..db import get_session
from ..models import CoachCluster
from ..schemas import CoachOut
from ..services import coach as C

router = APIRouter(tags=["coach"])


@router.get("/coach", response_model=CoachOut)
def coach(s: Session = Depends(get_session)):
    if s.exec(select(CoachCluster)).first() is None and C.SNAPSHOT.exists():
        return CoachOut(**json.loads(C.SNAPSHOT.read_text(encoding="utf-8")))   # DB was reseeded: serve the committed snapshot
    return C.build_out(s)
