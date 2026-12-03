from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import serializers


class PhotoField(serializers.FileField):
    def to_internal_value(self, data):
        upload = super().to_internal_value(data)
        if upload.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Choose an image under 5 MB.", code="photo_size")
        try:
            with Image.open(upload) as source:
                if source.format not in {"JPEG", "PNG", "WEBP"} or source.width * source.height > 20_000_000:
                    raise ValueError("Unsupported image")
                page = ImageOps.exif_transpose(source)
                page.thumbnail((1800, 1800))
                page = page.convert("RGBA")
                rgb = Image.new("RGB", page.size, "white")
                rgb.paste(page, mask=page.getchannel("A"))
                buffer = BytesIO()
                rgb.save(buffer, "JPEG", quality=88)
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
            raise serializers.ValidationError(
                "Choose a readable JPG, PNG or WebP image.", code="photo_invalid"
            )
        return buffer.getvalue()
