# Title reader files
- `title-reader.js`: Lib'row's own worker that finds and reads the words on a cover photo.
- `find-text.onnx`, `read-text.onnx`: PaddleOCR PP-OCRv6 small models (Apache-2.0, see `LICENSE-models.txt`), from https://github.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models. `read-text.onnx` was changed: its output is trimmed to the letters in `letters.json`, which makes it smaller and reads the same.
- `letters.json`: the letters the reader knows, in the order the model gives them.
- `ort*`: onnxruntime-web 1.23.2, Copyright (c) Microsoft Corporation, MIT License (https://github.com/microsoft/onnxruntime/blob/main/LICENSE).
- `clean-cover.js`: Lib'row's own worker that cleans a cover photo: cuts away the table, straightens the book, softens glare. Plain picture maths, no AI.
- `opencv.js`: OpenCV 4.10 for the web, from https://www.npmjs.com/package/@techstark/opencv-js (Apache License 2.0, https://github.com/opencv/opencv/blob/4.x/LICENSE).
