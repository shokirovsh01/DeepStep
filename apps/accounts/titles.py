CASE_PRICE = 3

# Each prize retains its weight even after it has been unlocked.
TITLES = {
    "curious": ("common", 66),
    "pathfinder": ("common", 66),
    "quick_mind": ("common", 66),
    "keen_eye": ("common", 66),
    "page_turner": ("common", 66),
    "steady_hand": ("common", 66),
    "problem_solver": ("common", 66),
    "idea_hunter": ("common", 66),
    "note_keeper": ("common", 66),
    "first_step": ("common", 66),
    "night_scholar": ("common", 66),
    "bright_spark": ("common", 66),
    "patient_mind": ("common", 66),
    "proof_reader": ("common", 66),
    "equation_whisperer": ("rare", 6),
    "lab_explorer": ("rare", 6),
    "tactician": ("rare", 6),
    "logic_cartographer": ("rare", 6),
    "proof_smith": ("rare", 6),
    "orbit_guide": ("rare", 6),
    "formula_alchemist": ("rare", 6),
    "chess_strategist": ("rare", 6),
    "pattern_seeker": ("rare", 6),
    "word_architect": ("rare", 6),
    "element_keeper": ("rare", 6),
    "deepstep_pioneer": ("legendary", 2),
    "polymath": ("legendary", 2),
    "knowledge_atlas": ("legendary", 2),
    "sigma_master": ("legendary", 2),
    "star_scholar": ("legendary", 2),
}


ACHIEVEMENTS = {
    "first_fix": ("common", 1),
    "physics_repair": ("rare", 5),
    "mistake_detective": ("rare", 10),
    "three_disciplines": ("rare", 3),
    "perfect_five": ("legendary", 5),
}


def title_info(code):
    entry = TITLES.get(code) or ACHIEVEMENTS.get(code)
    return {"code": code, "tier": entry[0]} if entry else None
