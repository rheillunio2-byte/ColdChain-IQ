# Default bands used only to pre-fill a shipment's range from its category.
# Calibrate with food-safety experts before real-world use.
PRODUCT_BANDS = {
    "seafood": (0.0, 4.0), "dairy": (1.0, 5.0),
    "produce": (1.0, 4.0), "meat": (-2.0, 2.0),
}


def default_band(category: str | None) -> tuple[float, float] | None:
    return PRODUCT_BANDS.get((category or "").lower())


def assess_risk(temperature_c: float, low: float, high: float) -> dict:
    """Transparent score: 8 inside the range, rising 18 points per degree outside it."""
    if low <= temperature_c <= high:
        score = 8
    else:
        distance = low - temperature_c if temperature_c < low else temperature_c - high
        score = min(100, 35 + round(distance * 18))
    level = "low" if score < 35 else "high" if score < 75 else "critical"
    return {"risk_score": score, "risk_level": level}
