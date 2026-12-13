
from ai_engine.rules.zone_config import (
    validate_normalized_polygon,
    normalized_to_pixel_polygon
)


normalized_zone = [
    (0.18, 0.21),
    (0.78, 0.21),
    (0.78, 0.65),
    (0.18, 0.65)
]

# Validate polygon
assert validate_normalized_polygon(normalized_zone)

# Convert for our CCTV frame
pixel_zone = normalized_to_pixel_polygon(
    normalized_zone,
    width=270,
    height=480
)

print("Normalized polygon:", normalized_zone)
print("Pixel polygon:", pixel_zone)

# Verify conversion
assert pixel_zone == [
    (48, 101),
    (210, 101),
    (210, 311),
    (48, 311)
]

# Test invalid coordinate
invalid_zone = [
    (0.2, 0.2),
    (1.5, 0.2),
    (0.2, 0.8)
]

try:
    validate_normalized_polygon(invalid_zone)
except ValueError as error:
    print("Invalid polygon rejected:", error)
else:
    raise AssertionError("Invalid polygon was accepted")

print("\nZone configuration tests passed!")
