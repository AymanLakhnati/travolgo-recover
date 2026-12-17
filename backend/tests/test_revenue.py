from app.services.revenue import lost_revenue, expected_recoverable, recoverable_mad, band, clamp_recoverability


def test_lost_revenue_basic():
    assert lost_revenue(1450, 3, 1) == 4350
    assert lost_revenue(800, 2, 2) == 3200


def test_lost_revenue_degenerate():
    assert lost_revenue(0, 3, 1) == 0
    assert lost_revenue(900, 0, 1) == 0
    assert lost_revenue(900, 2, 0) == 0
    assert lost_revenue(-5, 2, 1) == 0


def test_recoverable_sum():
    assert expected_recoverable(1000, 70) == 700
    assert recoverable_mad([(1000, 70), (2000, 25), (500, 0)]) == 1200


def test_recoverability_clamped():
    assert clamp_recoverability(130) == 100 and clamp_recoverability(-4) == 0
    assert expected_recoverable(1000, 150) == 1000


def test_bands():
    assert band(70) == "High (70+)" and band(69) == "Medium (40-69)" and band(40) == "Medium (40-69)" and band(39) == "Low (<40)"
