
import math


def validate_normalized_polygon(polygon):

    if not isinstance(polygon, (list, tuple)):
        raise ValueError("Polygon must be a list or tuple")

    if len(polygon) < 3:
        raise ValueError("Polygon must contain at least 3 points")

    for point in polygon:

        if not isinstance(point, (list, tuple)) or len(point) != 2:
            raise ValueError("Each point must contain exactly x and y")

        x, y = point

        if not isinstance(x, (int, float)) or not isinstance(y, (int, float)):
            raise ValueError("Coordinates must be numeric")

        if not math.isfinite(x) or not math.isfinite(y):
            raise ValueError("Coordinates must be finite")

        if not (0 <= x <= 1 and 0 <= y <= 1):
            raise ValueError("Normalized coordinates must be between 0 and 1")

    return True


def normalized_to_pixel_polygon(polygon, width, height):

    validate_normalized_polygon(polygon)

    if width <= 0 or height <= 0:
        raise ValueError("Frame dimensions must be positive")

    pixel_polygon = []

    for x, y in polygon:

        pixel_x = round(x * (width - 1))
        pixel_y = round(y * (height - 1))

        pixel_polygon.append((pixel_x, pixel_y))

    return pixel_polygon
