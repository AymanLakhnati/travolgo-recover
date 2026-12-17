from sqlmodel import SQLModel, Session, create_engine
from .config import settings

engine = create_engine(f"sqlite:///{settings.db_path}", connect_args={"check_same_thread": False})


def init_db() -> None:
    from . import models  # noqa: F401  (register tables)
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    SQLModel.metadata.create_all(engine)
    migrate()


def migrate(eng=None) -> None:
    """Additive, idempotent migrations for an existing DB file (create_all never alters tables).
    conversation.dataset: added for the MultiWOZ import; existing rows become 'synthetic'."""
    from sqlalchemy import inspect, text
    eng = eng or engine
    if "conversation" not in inspect(eng).get_table_names():
        return
    cols = {c["name"] for c in inspect(eng).get_columns("conversation")}
    if "dataset" not in cols:
        with eng.begin() as conn:
            conn.execute(text("ALTER TABLE conversation ADD COLUMN dataset VARCHAR NOT NULL DEFAULT 'synthetic'"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_conversation_dataset ON conversation (dataset)"))


def get_session():
    with Session(engine) as s:
        yield s
