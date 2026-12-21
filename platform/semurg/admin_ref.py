"""Reference admin data: regions, district names in the 2026 Uzbek alphabet, approximate populations.

Populations are approximate (rounded 2025 estimates for regions, known sizes for the larger cities,
the rest split over rural districts by area). They are good enough for rates and maps, not official.
"""

# id (ISO 3166-2:UZ suffix), name, approximate population 2025
REGIONS: list[tuple[str, str, int]] = [
    ("TK", "Toşkent şahri", 3_095_000),
    ("QR", "Qoraqalpoğiston Respublikasi", 2_000_000),
    ("AN", "Andijon viloyati", 3_420_000),
    ("BU", "Buxoro viloyati", 2_000_000),
    ("FA", "Farğona viloyati", 4_000_000),
    ("JI", "Jizzax viloyati", 1_480_000),
    ("NG", "Namangan viloyati", 3_000_000),
    ("NW", "Navoiy viloyati", 1_060_000),
    ("QA", "Qaşqadaryo viloyati", 3_570_000),
    ("SA", "Samarqand viloyati", 4_200_000),
    ("SI", "Sirdaryo viloyati", 910_000),
    ("SU", "Surxondaryo viloyati", 2_830_000),
    ("TO", "Toşkent viloyati", 3_010_000),
    ("XO", "Xorazm viloyati", 1_980_000),
]

ADM1_TO_REGION = {
    "Tashkent": "TK", "Republic of Karakalpakstan": "QR", "Andijan Region": "AN", "Bukhara Region": "BU",
    "Fergana Region": "FA", "Jizzakh Region": "JI", "Namangan Region": "NG", "Navoiy Region": "NW",
    "Qashqadaryo Region": "QA", "Samarqand Region": "SA", "Sirdaryo Region": "SI", "Surxondaryo Region": "SU",
    "Tashkent Region": "TO", "Xorazm Region": "XO",
}

# geoBoundaries ADM2 names whose largest ADM1 overlap is wrong
REGION_OVERRIDE = {"Bektemir": "TK", "Sergeli": "TK", "Uchtepa": "TK", "Shirin city": "SI"}

T, S = " tumani", " şahri"

_D = {
    "AN": {"Andijan": "Andijon" + T, "Ulugnar": "Uluğnor" + T, "Khadjaabad": "Xöjaobod" + T,
           "Markhamat": "Marhamat" + T, "Asaka": "Asaka" + T, "Shakhrixan": "Şahrixon" + T, "Boz": "Böz" + T,
           "Djalalkuduk": "Jalaquduq" + T, "Bulakbashi": "Buloqboşi" + T, "Kurgantepa": "Qörğontepa" + T,
           "Balikchi": "Baliqçi" + T, "Khanabad city": "Xonobod" + S, "Altinkul": "Oltinköl" + T,
           "Andijan city": "Andijon" + S, "Izboskan": "Izboskan" + T, "Paxtaabad": "Paxtaobod" + T},
    "BU": {"Jondor": "Jondor" + T, "Bukhara": "Buxoro" + T, "Alat": "Olot" + T, "Karakul": "Qoraköl" + T,
           "Karaulbazar": "Qorovulbozor" + T, "Shafirkan": "Şofirkon" + T, "R\u0430mitan": "Romitan" + T,
           "Peshku": "Peşku" + T, "Kagan": "Kogon" + S, "Kagan city": "Kogon" + T, "Bukhara city": "Buxoro" + S,
           "Gijduvan": "Ğijduvon" + T, "Vabkent": "Vobkent" + T},
    "FA": {"Bagdad": "Bağdod" + T, "Uzbekistan": "Özbekiston" + T, "Besharik": "Beşariq" + T, "Sokh": "Söx" + T,
           "Fergana": "Farğona" + T, "Rishtan": "Rişton" + T, "Altiarik": "Oltiariq" + T,
           "Uchkuprik": "Uçköprik" + T, "Kuvasay city": "Quvasoy" + S, "Fergana city": "Farğona" + S,
           "Kokand city": "Qöqon" + S, "Furkat": "Furqat" + T, "Kushtepa": "Qöştepa" + T,
           "Buvayda": "Buvayda" + T, "Dangara": "Dangʼara" + T, "Yazyavan": "Yozyovon" + T, "Kuva": "Quva" + T,
           "Tashlak": "Toşloq" + T, "Margilan city": "Marğilon" + S},
    "JI": {"Farish": "Foriş" + T, "Gallyaaral": "Ğallaorol" + T, "Yangiabad": "Yangiobod" + T,
           "Dzhizak city": "Jizzax" + S, "Bakhmal": "Baxmal" + T, "Sharof Rashidov": "Şarof Raşidov" + T,
           "Zafarabad": "Zafarobod" + T, "Zarbdar": "Zarbdor" + T, "Za\u0430min": "Zomin" + T,
           "Paxtakor": "Paxtakor" + T, "Dustlik": "Döstlik" + T, "Mirzachul": "Mirzaçöl" + T,
           "Arnasay": "Arnasoy" + T},
    "NG": {"Pap": "Pop" + T, "Mingbulak": "Mingbuloq" + T, "Narin": "Norin" + T, "Chust": "Çust" + T,
           "Namangan": "Namangan" + T, "Turakurgan": "Töraqörğon" + T, "Yangikurgan": "Yangiqörğon" + T,
           "Kasansay": "Kosonsoy" + T, "Namangan city": "Namangan" + S, "Uychi": "Uyçi" + T,
           "Chartak": "Çortoq" + T, "Uchkurgan": "Uçqörğon" + T},
    "NW": {"Nurata": "Nurota" + T, "Navoi city": "Navoiy" + S, "Kiziltepa": "Qiziltepa" + T,
           "Karmana": "Karmana" + T, "Navbakhor": "Navbahor" + T, "Khatirchi": "Xatirçi" + T,
           "Uchkuduk": "Uçquduq" + T, "Kanimekh": "Konimex" + T, "Tamdi": "Tomdi" + T,
           "Zarafshan city": "Zarafşon" + S},
    "QA": {"Kasbi": "Kasbi" + T, "Mirishkar": "Mirişkor" + T, "Nishan": "Nişon" + T, "Mubarek": "Muborak" + T,
           "Kitab": "Kitob" + T, "Kamashi": "Qamaşi" + T, "Karshi": "Qarşi" + T, "Guzar": "Ğuzor" + T,
           "Dehkanabad": "Dehqonobod" + T, "Kasan": "Koson" + T, "Karshi city": "Qarşi" + S,
           "Chirakchi": "Çiroqçi" + T, "Yakkabag": "Yakkabоğ".replace("о", "o") + T},
    "QR": {"Karauzyak": "Qoraözak" + T, "Kungrad": "Qönğirot" + T, "Amudarya": "Amudaryo" + T,
           "Chimbay": "Çimboy" + T, "Kanlikul": "Qanliköl" + T, "Shumanay": "Şumanay" + T,
           "Khojeyli": "Xöjayli" + T, "Kegeyli": "Kegeyli" + T, "Muynak": "Möynoq" + T, "Nukus": "Nukus" + T,
           "Takhtakupir": "Taxtaköpir" + T, "Nukus city": "Nukus" + S, "Turtkul": "Törtköl" + T,
           "Ellikkala": "Ellikqalʼa" + T, "Beruniy": "Beruniy" + T},
    "SA": {"Nurabad": "Nurobod" + T, "Pakhtachi": "Paxtaçi" + T, "Pastdargom": "Pastdarğom" + T,
           "Ishtikhan": "Iştixon" + T, "Narpay": "Narpay" + T, "Kattakurgan": "Kattaqörğon" + T,
           "Kattakurgan city": "Kattaqörğon" + S, "Koshrabad": "Qöşrabot" + T,
           "Samarkand city": "Samarqand" + S, "Urgut": "Urgut" + T, "Samarkand": "Samarqand" + T,
           "Taylak": "Tayloq" + T, "Dzhambay": "Jomboy" + T, "Payarik": "Payariq" + T, "Akdarya": "Oqdaryo" + T,
           "Bulungur": "Bulunğur" + T},
    "SI": {"Sardoba": "Sardoba" + T, "Khavas": "Xovos" + T, "Mirzaabad": "Mirzaobod" + T,
           "Bayaut": "Boyovut" + T, "Yangiyer city": "Yangiyer" + S, "Gulistan city": "Guliston" + S,
           "Gulistan": "Guliston" + T, "Akaltin": "Oqoltin" + T, "Shirin city": "Şirin" + S},
    "SU": {"Termez": "Termiz" + T, "Baysun": "Boysun" + T, "Muzrabad": "Muzrabot" + T,
           "Sherabad": "Şerobod" + T, "Angor": "Angor" + T, "Sariasiya": "Sariosiyo" + T,
           "Dzharkurgan": "Jarqörğon" + T, "Termez city": "Termiz" + S, "Kizirik": "Qiziriq" + T,
           "Shurchi": "Şörçi" + T, "Kumkurgan": "Qumqörğon" + T, "Uzun": "Uzun" + T,
           "Altinsay": "Oltinsoy" + T, "Denau": "Denov" + T},
    "TK": {"Chilanzar": "Çilonzor" + T, "Yakkasaray": "Yakkasaroy" + T, "Almazar": "Olmazor" + T,
           "Shaykhantokhur": "Şayxontohur" + T, "Yunusabad": "Yunusobod" + T, "Yashnobod": "Yaşnobod" + T,
           "Mirabad": "Mirobod" + T, "Mirzo Ulugbek": "Mirzo Uluğbek" + T, "Bektemir": "Bektemir" + T,
           "Sergeli": "Sergeli" + T, "Uchtepa": "Uçtepa" + T},
    "TO": {"Bekabad": "Bekobod" + T, "Bekabad city": "Bekobod" + S, "Urtachirchik": "Örtaçirçiq" + T,
           "Kuyichirchik": "Quyiçirçiq" + T, "Akhangaran": "Ohangaron" + T, "Buka": "Böka" + T,
           "Pskent": "Piskent" + T, "Almalik city": "Olmaliq" + S, "Akhangaran city": "Ohangaron" + S,
           "Yangiyul": "Yangiyöl" + T, "Yangiyul city": "Yangiyöl" + S, "Zangiata": "Zangiota" + T,
           "Tashkent": "Toşkent" + T, "Yukarichirchik": "Yuqoriçirçiq" + T, "Parkent": "Parkent" + T,
           "Angren city": "Angren" + S, "Kibray": "Qibray" + T, "Bostanlik": "Böstonliq" + T,
           "Chirchik city": "Çirçiq" + S, "Nurafshon city": "Nurafşon" + S},
    "XO": {"Khiva": "Xiva" + T, "Shavat": "Şovot" + T, "Koshkupir": "Qöşköpir" + T, "Gurlen": "Gurlan" + T,
           "Khazarasp": "Hazorasp" + T, "Khanka": "Xonqa" + T, "Yangiarik": "Yangiariq" + T,
           "Bagat": "Boğot" + T, "Urgench": "Urganç" + T, "Yangibazar": "Yangibozor" + T,
           "Urgench city": "Urganç" + S, "Khiva city": "Xiva" + S},
}
DISTRICT_NAMES = {(rid, gb): name for rid, m in _D.items() for gb, name in m.items()}

# Districts not in the 2020 geoBoundaries set (newer or merged there): point center only, no polygon.
MISSING_DISTRICTS: list[tuple[str, str, float, float]] = [
    ("TK", "Yangihayot" + T, 41.2290, 69.2050),
    ("TO", "Çinoz" + T, 40.9400, 68.7700),
    ("TO", "Oqqörğon" + T, 40.8800, 69.0500),
    ("SI", "Sayxunobod" + T, 40.6600, 68.7600),
    ("SI", "Sirdaryo" + T, 40.8500, 68.6600),
    ("NG", "Davlatobod" + T, 41.0300, 71.6000),
    ("NG", "Yangi Namangan" + T, 40.9800, 71.6900),
    ("NW", "Ğozğon" + S, 40.5900, 65.4900),
    ("QA", "Şahrisabz" + T, 39.0300, 66.8800),
    ("QA", "Şahrisabz" + S, 39.0570, 66.8340),
    ("QA", "Kökdala" + T, 38.9200, 66.3800),
    ("QR", "Bozatov" + T, 43.0300, 59.3000),
    ("QR", "Taxiatoş" + S, 42.3200, 59.6000),
    ("SU", "Bandixon" + T, 37.8800, 67.4100),
    ("XO", "Tuproqqalʼa" + T, 41.1800, 61.3000),
]

# Known city populations (approximate), by our district name; Tashkent city districts too.
CITY_POPULATION = {
    "Andijon" + S: 470_000, "Xonobod" + S: 45_000, "Buxoro" + S: 290_000, "Kogon" + S: 65_000,
    "Farğona" + S: 300_000, "Qöqon" + S: 260_000, "Marğilon" + S: 240_000, "Quvasoy" + S: 95_000,
    "Jizzax" + S: 185_000, "Namangan" + S: 650_000, "Navoiy" + S: 155_000, "Zarafşon" + S: 85_000,
    "Ğozğon" + S: 10_000, "Qarşi" + S: 290_000, "Şahrisabz" + S: 145_000, "Nukus" + S: 330_000,
    "Taxiatoş" + S: 80_000, "Samarqand" + S: 580_000, "Kattaqörğon" + S: 95_000, "Guliston" + S: 95_000,
    "Yangiyer" + S: 50_000, "Şirin" + S: 20_000, "Termiz" + S: 190_000, "Bekobod" + S: 90_000,
    "Olmaliq" + S: 135_000, "Ohangaron" + S: 60_000, "Angren" + S: 190_000, "Çirçiq" + S: 160_000,
    "Nurafşon" + S: 50_000, "Yangiyöl" + S: 75_000, "Urganç" + S: 150_000, "Xiva" + S: 95_000,
    "Bektemir" + T: 37_000, "Çilonzor" + T: 340_000, "Mirobod" + T: 160_000, "Mirzo Uluğbek" + T: 330_000,
    "Olmazor" + T: 370_000, "Sergeli" + T: 230_000, "Şayxontohur" + T: 350_000, "Uçtepa" + T: 280_000,
    "Yakkasaroy" + T: 125_000, "Yaşnobod" + T: 300_000, "Yangihayot" + T: 190_000, "Yunusobod" + T: 383_000,
}
