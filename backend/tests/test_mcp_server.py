"""The MCP server, tested as a client sees it: a real subprocess over stdio, on a temporary database."""
import os, shutil, sqlite3, sys
from contextlib import asynccontextmanager
from pathlib import Path
import pytest
from mcp import Client, StdioServerParameters
from app.services.draft_guard import check_message

ROOT = Path(__file__).resolve().parents[2]
OFFER = {"hotel_name": "Acorn Guest House", "list_nightly_aed": 465, "nightly_aed": 419, "total_aed": 1257,
         "discount_pct_applied": 9.89}
GOOD = "Hi! Acorn Guest House is free for your 3 nights at AED 419/night, AED 1,257 in total. Shall I hold it?"


@pytest.fixture
def db(tmp_path):
    p = tmp_path / "t.db"
    shutil.copyfile(ROOT / "data" / "travolgo.db", p)
    return p


@asynccontextmanager
async def connect(db):
    async with Client(StdioServerParameters(command=sys.executable, args=[str(ROOT / "backend" / "mcp_server.py")],
                                            env={**os.environ, "DB_PATH": str(db), "DEMO_MODE": "1"})) as c:
        yield c


async def ok(c, tool, **args):
    r = await c.call_tool(tool, args)
    assert not r.is_error, r.content
    return r.structured_content


async def fails(c, tool, **args):
    r = await c.call_tool(tool, args)
    assert r.is_error
    return r.content[0].text


def row(db, conv_id):
    with sqlite3.connect(db) as con:
        return con.execute("select body, status, source, edited_body from winbackdraft where conv_id=?", (conv_id,)).fetchone()


async def priced(c, discount=0):
    """First lead, a hotel, its offer and a message that matches it."""
    conv = (await ok(c, "list_lost_bookings", limit=1))["bookings"][0]["conversation_id"]
    hotel = (await ok(c, "search_hotels", limit=1))["hotels"][0]["id"]
    o = await ok(c, "make_offer", hotel_id=hotel, nights=2, discount_pct=discount)
    msg = f"Hi! {o['hotel_name']} is AED {o['nightly_aed']} a night, AED {o['total_aed']} in total. Shall I hold it?"
    return dict(conversation_id=conv, hotel_id=hotel, nights=2, discount_pct=discount, message=msg)


async def test_no_tool_can_approve_or_send(db):
    async with connect(db) as c:
        tools = {t.name: t for t in (await c.list_tools()).tools}
        assert set(tools) == {"list_lost_bookings", "get_lost_booking", "search_hotels", "make_offer", "save_draft"}
        assert [n for n, t in tools.items() if not t.annotations.read_only_hint] == ["save_draft"]


async def test_full_flow_saves_an_unsent_draft(db):
    async with connect(db) as c:
        args = await priced(c, discount=5)
        chat = await ok(c, "get_lost_booking", conversation_id=args["conversation_id"])
        assert chat["transcript_untrusted"] and chat["root_cause"]
        r = await ok(c, "save_draft", **args)
        assert r["status"] == "draft" and r["sent"] is False
    assert row(db, args["conversation_id"]) == (args["message"], "draft", "mcp", None)


async def test_discount_is_capped(db):
    async with connect(db) as c:
        hotel = (await ok(c, "search_hotels", limit=1))["hotels"][0]["id"]
        o = await ok(c, "make_offer", hotel_id=hotel, nights=1, discount_pct=90)
        assert o["capped"] and o["discount_pct_applied"] <= 12


async def test_message_that_promises_more_is_rejected(db):
    async with connect(db) as c:
        args = await priced(c, discount=90)
        before = row(db, args["conversation_id"])
        args["message"] += " That is 90% off!"
        assert "promises 90%" in await fails(c, "save_draft", **args)
    assert row(db, args["conversation_id"]) == before


async def test_free_extras_come_from_the_hotel_record(db):
    async with connect(db) as c:
        args = await priced(c)
        hotels = (await ok(c, "search_hotels", limit=10))["hotels"]
        hotel = next(h for h in hotels if h["internet"] and not h["parking"])
        o = await ok(c, "make_offer", hotel_id=hotel["id"], nights=2)
        assert o["free_perks"] == ["free wifi"]
        text = f"Hi! {o['hotel_name']} is AED {o['nightly_aed']} a night, with free wifi"
        args.update(hotel_id=hotel["id"], message=text + " and free parking.")
        assert "parking" in await fails(c, "save_draft", **args)
        await ok(c, "save_draft", **{**args, "message": text + "."})


@pytest.mark.parametrize("change", ["status='approved'", "status='sent'", "edited_body='Edited by a person'"])
async def test_human_decisions_are_never_overwritten(db, change):
    async with connect(db) as c:
        args = await priced(c)
        await ok(c, "save_draft", **args)
        with sqlite3.connect(db) as con:
            con.execute(f"update winbackdraft set {change} where conv_id=?", (args["conversation_id"],))
        before = row(db, args["conversation_id"])
        assert "can't be replaced" in await fails(c, "save_draft", **args)
    assert row(db, args["conversation_id"]) == before


async def test_bad_ids_explain_what_to_do(db):
    async with connect(db) as c:
        assert "list_lost_bookings" in await fails(c, "get_lost_booking", conversation_id=1)
        assert "search_hotels" in await fails(c, "make_offer", hotel_id=1, nights=1)
        assert "search_hotels" in await fails(c, "make_offer", hotel_id=99999, nights=1)


async def test_unknown_root_cause_is_an_error_not_an_empty_list(db):
    async with connect(db) as c:
        await fails(c, "list_lost_bookings", root_cause="nonsense")
        assert (await ok(c, "list_lost_bookings", root_cause="missing_info"))["total"] > 0


async def test_policy_and_prompt(db):
    async with connect(db) as c:
        assert "12%" in (await c.read_resource("recover://policy")).contents[0].text
        p = await c.get_prompt("win_back", {"conversation_id": "42"})
        assert "42" in p.messages[0].content.text


def test_guard_accepts_a_matching_message():
    assert check_message(GOOD, OFFER) == []


@pytest.mark.parametrize("text, expected", [
    (GOOD.replace("419", "99"), "AED 99 is not in the offer"),
    (GOOD.replace("AED 419", "99 dirhams"), "AED 99 is not in the offer"),
    (GOOD + " You save 10%.", "promises 10%"),
    (GOOD + " You save 10 percent.", "promises 10%"),
    (GOOD + " About £90.", "AED only"),
    (GOOD.replace("Acorn Guest House", "The hotel"), "Name the hotel"),
    ("Acorn Guest House is still free. Shall I hold it?", "Quote the offer"),
    (GOOD + " word" * 60, "maximum is 60"),
    ("", "empty"),
])
def test_guard_rejects(text, expected):
    assert expected in " ".join(check_message(text, OFFER))
