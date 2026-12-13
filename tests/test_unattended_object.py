
from ai_engine.rules.unattended_object_detector import (
    UnattendedObjectDetector
)


detector = UnattendedObjectDetector(
    stationary_seconds=10,
    no_person_seconds=5,
    proximity_radius=100,
    movement_threshold=20
)


def make_bag(track_id=10, x=100):
    return {
        "track_id": track_id,
        "class_name": "backpack",
        "bbox": [x - 10, 90, x + 10, 110]
    }


def make_person(track_id=1, x=120):
    return {
        "track_id": track_id,
        "class_name": "person",
        "bbox": [x - 10, 80, x + 10, 120]
    }


# TEST 1: Bag first appears near a person
events = detector.process(
    [make_bag(), make_person()],
    0
)

assert len(events) == 0
print("Test 1 passed: Initial observation does not trigger")


# TEST 2: Bag is stationary, but duration is insufficient
events = detector.process(
    [make_bag()],
    8
)

assert len(events) == 0
print("Test 2 passed: Insufficient stationary duration")


# TEST 3: Bag remains stationary and person stays away
events = detector.process(
    [make_bag()],
    12
)

assert len(events) == 1
assert events[0]["track_id"] == 10
assert events[0]["event_type"] == "unattended_object_candidate"

print("Test 3 passed: Unattended-object candidate detected")


# TEST 4: No duplicate event for the same stationary period
events = detector.process(
    [make_bag()],
    14
)

assert len(events) == 0
print("Test 4 passed: Duplicate event prevented")


# TEST 5: A person returns near the bag
events = detector.process(
    [make_bag(), make_person()],
    16
)

assert len(events) == 0
print("Test 5 passed: Nearby person observed")


# TEST 6: Person leaves again
events = detector.process(
    [make_bag()],
    22
)

print("DEBUG STATE:", detector.object_states[10])

assert len(events) == 1
print("Test 6 passed: New unattended period detected")


print("\nAll unattended-object tests passed!")
