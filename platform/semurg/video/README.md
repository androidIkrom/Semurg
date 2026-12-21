# Video qidiruv: real footage pipeline

Offline, on a laptop CPU (not in CI). Output is committed in `web/public/video/`.

```
pip install -e ".[video]"      # opencv-python-headless (OpenCV DNN runs the ONNX models), no torch
# models (opencv_zoo, Apache-2.0) into platform/.cache/video/models/:
#   object_detection_yolox_2022nov.onnx, face_detection_yunet_2023mar.onnx, face_recognition_sface_2021dec.onnx
#   from https://github.com/opencv/opencv_zoo/tree/main/models (git LFS: media.githubusercontent.com/media/opencv/opencv_zoo/main/models/...)
cd platform
python -m semurg.video.fetch      # Commons download + cut -> .cache/video/{raw,cut}/, .cache/video/sources.json (about 1 min)
python -m semurg.video.export     # detect, track, blur, encode -> web/public/video/ (about 10 min)
pytest tests/test_video.py
```

- `fetch.py`: the clip list (Commons file, cut range, synthetic camera and time). Only CC0 / CC BY / CC BY-SA files
  pass the licence check; the page URL, file URL, author and licence are recorded in `sources.json` and `SOURCES.md`.
- `detect.py`: YOLOX-S person boxes at 5 fps, greedy IoU tracker, clothing colour per body band (HSV bins into
  qora, oq, kulrang, qizil, kök, yaşil, sariq, jigarrang, bejeviy), YuNet faces, SFace embeddings for good faces.
- `export.py`: blurs every face in every frame (YuNet boxes from the frame and 3 frames either side, a second YuNet
  pass on the 2x upscaled frame at a low threshold, and the head region of every person box at a low threshold),
  encodes H.264 CRF 28 with faststart and no audio, cuts thumbnails from the blurred frames, writes `index.json`,
  `faces.json` and `SOURCES.md`. Debug frames with boxes go to `platform/out/video_debug/` (not published).
- Privacy: face embeddings exist only in the export process's memory. `faces.json` holds the top-10 cosine scores per
  face track at or above the SFace threshold 0.363, never vectors. Tracks are anonymous and are not linked to any
  synthetic person, case or suspect. Camera, district and time are synthetic and conditional.
- Camera ids are the full-scale ones (`--scale full`, the deployed bundle): Olmazor K01129-K01132, Çilonzor K01061-K01063.
