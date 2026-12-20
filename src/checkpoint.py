# ===============================
# src/checkpoint.py
# ===============================
#
# Where LangGraph saves each chat's messages (the "checkpointer"):
#   - SQLite (local):     CHECKPOINT_DB file, e.g. data/checkpoints.db
#   - Postgres (deployed): the same database as DATABASE_URL (Neon), so chats
#                          survive restarts and redeploys (Render's disk does not)
#
#   with open_checkpointer(settings) as saver:
#       graph = build_graph(llm, checkpointer=saver)
# ===============================

import sqlite3
from contextlib import contextmanager
from pathlib import Path

from langgraph.checkpoint.sqlite import SqliteSaver

from src.config import Settings
from src.db import psycopg_url


@contextmanager
def open_checkpointer(settings: Settings):
    """
    Open the agent's chat memory (LangGraph checkpointer) and close it when done.
    means Postgres DATABASE_URL -> PostgresSaver on a small connection pool (creates its tables);
    otherwise -> SqliteSaver in CHECKPOINT_DB (data/checkpoints.db).
    """
    if settings.is_postgres:
        # imported here so local SQLite use does not need psycopg
        from langgraph.checkpoint.postgres import PostgresSaver
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool

        pool = ConnectionPool(
            psycopg_url(settings.database_url),
            min_size=1,
            max_size=5,
            # settings PostgresSaver needs; prepare_threshold=0 also works behind poolers
            kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
            check=ConnectionPool.check_connection,  # Neon drops idle connections
            open=True,
        )
        try:
            saver = PostgresSaver(pool)
            saver.setup()  # creates / migrates its tables
            yield saver
        finally:
            pool.close()
    else:
        Path(settings.checkpoint_db).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(settings.checkpoint_db, check_same_thread=False)
        try:
            yield SqliteSaver(conn)
        finally:
            conn.close()
