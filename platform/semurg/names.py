"""Uzbek name pools (2026 alphabet) and spelling variants: 1995 Latin, Cyrillic, swapped order."""

from __future__ import annotations

MALE = [
    "Şerzod", "Ötkir", "Ğayrat", "Maʼruf", "Hasan", "Husan", "Aziz", "Bobur", "Jasur", "Javohir", "Sardor",
    "Doniyor", "Akmal", "Anvar", "Bahodir", "Dilşod", "Eldor", "Farrux", "Ğolib", "Ilhom", "Islom", "Jamşid",
    "Komil", "Laziz", "Mansur", "Nodir", "Odil", "Rustam", "Sanjar", "Temur", "Ulugbek", "Vohid", "Xurşid",
    "Yusuf", "Zafar", "Abdulla", "Alişer", "Asror", "Behzod", "Botir", "Dilmurod", "Fazliddin", "Ğulom",
    "Ibrohim", "Jahongir", "Kamol", "Mirzo", "Muhammad", "Nurbek", "Otabek", "Qahramon", "Rahim", "Ravşan",
    "Saidakbar", "Şohruh", "Şuxrat", "Toxir", "Umid", "Xasan", "Yorqin", "Zokir", "Elyor", "Azamat", "Bekzod",
    "Çori", "Davron", "Erkin", "Faxriddin", "Hamid", "Inom", "Jonibek", "Lutfullo", "Murod", "Nuriddin",
    "Öktam", "Pölat", "Qudrat", "Sobir", "Tolib", "Ummat", "Valijon", "Xayrullo", "Yölçi", "Zarif", "Ikrom",
]
FEMALE = [
    "Dilnoza", "Gulnora", "Malika", "Nigora", "Sevara", "Madina", "Zarina", "Kamola", "Feruza", "Nodira",
    "Şahnoza", "Mohira", "Dilorom", "Gulçehra", "Yulduz", "Lola", "Muxlisa", "Nilufar", "Oydin", "Barno",
    "Ziyoda", "Umida", "Xilola", "Durdona", "Mavluda", "Saodat", "Rayhona", "Muqaddas", "Gözal", "Ğunça",
    "Dildora", "Iroda", "Kumuş", "Laylo", "Maftuna", "Nasiba", "Ozoda", "Robiya", "Sabina", "Tamara",
    "Ugiloy", "Visola", "Zuhra", "Çarosxon", "Şoira", "Ömida", "Hulkar", "Aziza", "Bahor", "Dilbar",
]
SURNAME_ROOTS = [
    "Karim", "Qodir", "Rahim", "Yöldoş", "Toşmat", "Ergaş", "Sobir", "Nazar", "Usmon", "Yusup", "Abdulla",
    "Rasul", "Xolmat", "Haydar", "Ismoil", "Jöra", "Mirzo", "Nurmat", "Ortiq", "Pölat", "Qurbon", "Saidov",
    "Tursun", "Umar", "Valiyev", "Xudoyberdi", "Yoqub", "Zokir", "Aliyev", "Boboj", "Çori", "Davlat", "Eşmat",
    "Fayzull", "Ğafur", "Hamro", "Ibrohim", "Jalol", "Komil", "Latip", "Mamat", "Normat", "Olim", "Rajab",
    "Sultan", "Tojiboy", "Ubayd", "Xasan", "Yunus", "Zarif", "Bakir", "Hakim", "Sodiq", "Şukur", "Ahmad",
    "Kamol", "Murod", "Salim", "Turğun", "Azim", "Berdi", "Erkin", "Jamol", "Nabi", "Ravşan", "Tolib",
]


def surname(root: str, female: bool) -> str:
    for suf in ("iyev", "yev", "ov", "ev"):
        if root.endswith(suf) and len(root) > len(suf) + 2:
            root = root[: -len(suf)] + ("i" if suf == "iyev" else "")
            break
    if root.endswith("o"):
        root, end = root[:-1] + "a", "yev"
    elif root.endswith(("a", "i")):
        end = "yev"
    elif root.endswith(("ş", "ç", "j", "y")):
        end = "ev"
    else:
        end = "ov"
    return root + end + ("a" if female else "")


def patronymic(father: str, female: bool) -> str:
    return father + (" qizi" if female else " öğli")


# ---- spelling variants ----

_TO_1995 = [("ö", "o‘"), ("Ö", "O‘"), ("ğ", "g‘"), ("Ğ", "G‘"), ("ş", "sh"), ("Ş", "Sh"), ("ç", "ch"), ("Ç", "Ch"),
            ("ʼ", "’")]
_TO_1995_ASCII = [("ö", "o'"), ("Ö", "O'"), ("ğ", "g'"), ("Ğ", "G'"), ("ş", "sh"), ("Ş", "Sh"), ("ç", "ch"),
                  ("Ç", "Ch"), ("ʼ", "'")]


def to_1995(text: str, ascii_apostrophe: bool = False) -> str:
    for a, b in _TO_1995_ASCII if ascii_apostrophe else _TO_1995:
        text = text.replace(a, b)
    return text


_CYR_MULTI = [("yo", "ё"), ("yu", "ю"), ("ya", "я"), ("ts", "ц"), ("Yo", "Ё"), ("Yu", "Ю"), ("Ya", "Я")]
_CYR = {
    "a": "а", "b": "б", "v": "в", "g": "г", "d": "д", "e": "е", "j": "ж", "z": "з", "i": "и", "y": "й",
    "k": "к", "l": "л", "m": "м", "n": "н", "o": "о", "p": "п", "r": "р", "s": "с", "t": "т", "u": "у",
    "f": "ф", "x": "х", "q": "қ", "h": "ҳ", "ö": "ў", "ğ": "ғ", "ş": "ш", "ç": "ч", "ʼ": "ъ", "c": "ц",
}


def to_cyrillic(text: str) -> str:
    """2026 Latin to Uzbek Cyrillic (good enough for names and places)."""
    for a, b in _CYR_MULTI:
        text = text.replace(a, b)
    out = []
    for i, ch in enumerate(text):
        low = ch.lower()
        if low == "e" and (i == 0 or not text[i - 1].isalpha()):
            c = "э"
        else:
            c = _CYR.get(low, ch)
        out.append(c.upper() if ch.isupper() else c)
    return "".join(out)
