from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WORKS = {
    "algebra": (
        "Solve 3(x - 2) = 12. Show the steps.",
        "3(x - 2) = 12\nx - 2 = 4\nx = 6\nCheck: 3(6 - 2) = 12.",
        "3(x - 2) = 12\nx - 2 = 4\nx = 2",
    ),
    "physics": (
        "A cyclist travels 12 km in 30 min.\nFind the average speed in km/h.",
        "30 min = 0.5 h\nv = d / t\nv = 12 km / 0.5 h = 24 km/h",
        "30 min = 0.3 h\nv = d / t\nv = 12 km / 0.3 h = 40 km/h",
    ),
    "chemistry": (
        "Count the hydrogen and oxygen atoms in 3H2O.",
        "Each H2O has 2 H atoms and 1 O atom.\nH: 3 x 2 = 6 atoms\nO: 3 x 1 = 3 atoms",
        "Each H2O has 2 H atoms and 1 O atom.\nH: 3 x 2 = 6 atoms\nO: 1 atom",
    ),
}
EXTRA_WORKS = {
    "algebra": (
        "Solve x^2 - 7x + 12 = 0 over the real numbers. Show the steps.",
        "x^2 - 7x + 12 = (x - 3)(x - 4).\n(x - 3)(x - 4) = 0\nTherefore x = 3 or x = 4.",
        "x^2 - 7x + 12 = (x - 3)(x - 4).\n(x - 3)(x - 4) = 0\nTherefore x = 3 is the only root.",
    ),
    "physics": (
        "A 6-ohm resistor and a 3-ohm resistor are connected in parallel.\nFind their equivalent resistance.",
        "1/R = 1/6 + 1/3 = 1/2 per ohm.\nTherefore R = 2 ohms.",
        "R = R1 + R2.\nR = 6 + 3 = 9 ohms.",
    ),
    "chemistry": (
        "A solution is made from 12 g of salt and 108 g of water.\nFind the mass percentage of salt.",
        "Mass of solution: 12 g + 108 g = 120 g.\nMass percentage: 100% x 12/120 = 10%.",
        "Mass percentage: 100% x 12/108 = 11.1%.",
    ),
}

EXPECTED = {
    "correct": {"correct"},
    "mistake": {"partial", "incorrect"},
    "unreadable": {"unclear"},
}


def worksheet_photo(text, *, unreadable=False):
    paper = "#fffdf3"
    image = Image.new("RGB", (1000, 360), paper)
    draw = ImageDraw.Draw(image)
    for y in range(56, 330, 50):
        draw.line((28, y, 970, y), fill="#d9e5f4", width=2)
    draw.multiline_text(
        (42, 24), text, font=ImageFont.load_default(size=30), spacing=10, fill="#192f66"
    )
    image = image.rotate(-1.5, fillcolor=paper, resample=Image.Resampling.BICUBIC)
    if unreadable:
        image = image.resize((25, 9)).resize(image.size).filter(ImageFilter.GaussianBlur(5))

    buffer = BytesIO()
    image.save(buffer, "JPEG", quality=88)
    return SimpleUploadedFile("example.jpg", buffer.getvalue(), content_type="image/jpeg")


def sample_submission(subject, case, locale, *, extended=False, text=False):
    task, correct, mistake = (EXTRA_WORKS if extended else WORKS)[subject]
    if text:
        return {"subject": subject, "locale": locale, "task": task,
                "solution": mistake if case == "mistake" else correct}
    return {
        "subject": subject,
        "locale": locale,
        "task_photo": worksheet_photo(task),
        "solution_photo": worksheet_photo(
            mistake if case == "mistake" else correct, unreadable=case == "unreadable"
        ),
    }
