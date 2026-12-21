# Video sources

Real open-licence footage is a user-approved exception to the synthetic-only rule; no biometric vectors are published.

All clips are from Wikimedia Commons. Changes for every clip: cut to the time range below, scaled to 1280 px wide at 25 fps, audio removed, every face blurred (YuNet face boxes expanded 30 %, plus the head region of every detected person), re-encoded as H.264 (CRF 28). The camera id, district and time in index.json are synthetic and conditional; the real places are listed here.

Licence of the published files: every source is CC BY-SA, so each derived clip and its thumbnails (cut, scaled, faces blurred) are released under the same CC BY-SA version as their source, with the attribution below (author, title, link). Semurg's code is not covered by this.

| clip | title | author | licence | source | cut |
| --- | --- | --- | --- | --- | --- |
| clip01 | Calle Preciados Madrid.ogv | OsvaldoGago | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Calle_Preciados_Madrid.ogv | 4 s - 20 s |
| clip02 | Calle preciados.ogv | OsvaldoGago www.fotografar.net | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Calle_preciados.ogv | 2 s - 17 s |
| clip03 | Cruce peatonal de Eje Central Lázaro Cárdenas y Avenida Madero, Ciudad de México.webm | ProtoplasmaKid | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | https://commons.wikimedia.org/wiki/File:Cruce_peatonal_de_Eje_Central_L%C3%A1zaro_C%C3%A1rdenas_y_Avenida_Madero,_Ciudad_de_M%C3%A9xico.webm | 20 s - 36 s |
| clip04 | Tbilisi Georgia - Mobile Graphy - ambience sound - lifestyle 03.ogv | Mostafameraji | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | https://commons.wikimedia.org/wiki/File:Tbilisi_Georgia_-_Mobile_Graphy_-_ambience_sound_-_lifestyle_03.ogv | 2 s - 18 s |
| clip05 | Tbilisi Georgia - Mobile Graphy - ambience sound - lifestyle 07.ogv | Mostafameraji | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | https://commons.wikimedia.org/wiki/File:Tbilisi_Georgia_-_Mobile_Graphy_-_ambience_sound_-_lifestyle_07.ogv | 2 s - 17 s |
| clip06 | Tbilisi Georgia - Mobile Graphy - ambience sound - lifestyle 02.ogv | Mostafameraji | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | https://commons.wikimedia.org/wiki/File:Tbilisi_Georgia_-_Mobile_Graphy_-_ambience_sound_-_lifestyle_02.ogv | 1 s - 16 s |
| clip07 | Alfama P1000761.ogv | deror_avi | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Alfama_P1000761.ogv | 2 s - 18 s |

## Models

| model | use | licence |
| --- | --- | --- |
| YOLOX-S `object_detection_yolox_2022nov.onnx` (opencv_zoo) | person detection, 5 fps | Apache-2.0 |
| YuNet `face_detection_yunet_2023mar.onnx` (opencv_zoo) | face detection for blurring and matching | Apache-2.0 |
| SFace `face_recognition_sface_2021dec.onnx` (opencv_zoo) | face similarity, computed offline | Apache-2.0 |

Face embeddings are never stored: faces.json holds only the top-10 cosine scores per face track. Tracks are anonymous and are not linked to any synthetic person, case or suspect.
