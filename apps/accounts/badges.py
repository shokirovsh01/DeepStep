BADGES = {
    "badge_spark": ("common", 24, "✦"),
    "badge_moon": ("common", 24, "☾"),
    "badge_compass": ("common", 24, "✥"),
    "badge_rook": ("rare", 9, "♜"),
    "badge_crystal": ("rare", 8, "◆"),
    "badge_comet": ("rare", 8, "☄"),
    "badge_crown": ("legendary", 3, "♛"),
}


def badge_info(code):
    if code not in BADGES:
        return None
    tier, _, symbol = BADGES[code]
    return {"code": code, "tier": tier, "symbol": symbol}
