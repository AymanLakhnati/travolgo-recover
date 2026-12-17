"""Rate limit for opt-in live Claude calls on a DEMO_MODE deployment."""
from app.config import settings
from app.llm import live as L


def _reset():
    L._by_ip.clear()
    L._day[1] = 0


def test_live_unavailable_without_key(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "live_enabled", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    _reset()
    assert L.live_available() is False
    assert L.try_acquire("1.1.1.1")[0] is False


def test_demo_without_live_flag_is_off(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "live_enabled", False)
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-test")
    _reset()
    assert L.live_available() is False


def test_per_ip_and_daily_caps(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "live_enabled", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-test")
    monkeypatch.setattr(settings, "live_per_ip_hour", 2)
    monkeypatch.setattr(settings, "live_daily_cap", 3)
    _reset()
    assert L.try_acquire("a")[0] and L.try_acquire("a")[0]
    ok, why = L.try_acquire("a")
    assert not ok and "per hour" in why
    assert L.try_acquire("b")[0]
    ok, why = L.try_acquire("c")
    assert not ok and "daily" in why


def test_force_live_is_scoped():
    assert L.force_live.get() is False
    with L.live_call():
        assert L.force_live.get() is True
    assert L.force_live.get() is False
