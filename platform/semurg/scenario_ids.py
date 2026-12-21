"""Fixed ids of every demo-scenario actor and object. The deck, video and demo name these; tests assert them.

Random generation can never produce them: random PINFLs have a non-zero second digit (these start with "000"),
and the phones, cards and plates below are reserved before random numbers are drawn.
"""

A_PINFL = ["00020260000001", "00020260000002", "00020260000003", "00020260000004", "00020260000005"]
A_PHONE_SHARED = "998901112233"
A_PHONES_OTHER = ["998934441111", "998934442222", "998934443333", "998934444444"]
A_PLATE = "01 A 555 KA"
A_CASES = ["case:A1", "case:A2", "case:A3"]

B_DROPPER_PINFL = ["00020260000011", "00020260000012", "00020260000013"]
B_ORGANIZER_PINFL = "00020260000014"
B_PHONES = ["998951230001", "998951230002", "998971230003", "998971230004", "998331230005"]
B_CARDS = ["9860000012340001", "9860000012340002", "9860000012340003"]
B_COLLECTORS = ["8600000056780001", "8600000056780002"]
B_COMPLAINTS = [f"complaint:B{i:02d}" for i in range(1, 41)]

C_PLATE = "01 B 707 SA"
C_OWNER_PINFL = "00020260000021"

D_MAHALLA = "TK-olmazor-m004"

RESERVED_PHONES = {A_PHONE_SHARED, *A_PHONES_OTHER, *B_PHONES}
RESERVED_CARDS = {*B_CARDS, *B_COLLECTORS}
RESERVED_PLATES = {A_PLATE, C_PLATE}


def plate_id(plate: str) -> str:
    return "vehicle:" + plate.replace(" ", "")


def object_ids() -> dict[str, list[str]]:
    return {
        "A": [*A_CASES, *(f"person:{p}" for p in A_PINFL), f"phone:{A_PHONE_SHARED}", plate_id(A_PLATE)],
        "B": [*(f"phone:{p}" for p in B_PHONES), *(f"card:{c}" for c in B_CARDS), *(f"card:{c}" for c in B_COLLECTORS),
              *(f"person:{p}" for p in B_DROPPER_PINFL), f"person:{B_ORGANIZER_PINFL}", *B_COMPLAINTS],
        "C": [plate_id(C_PLATE), f"person:{C_OWNER_PINFL}"],
        "D": [f"mahalla:{D_MAHALLA}"],
    }
