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
    # The committed snapshot is the full real-data (MultiWOZ) result incl. cluster members, rationale and method; it survives reseeds.
    if C.SNAPSHOT.exists():
        d = json.loads(C.SNAPSHOT.read_text(encoding="utf-8"))
        if d.get("dataset") == "multiwoz" or s.exec(select(CoachCluster)).first() is None:
            return CoachOut(**d)
    return C.build_out(s)
