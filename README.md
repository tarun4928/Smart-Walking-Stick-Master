# Smart Walking Stick — Unified Website

A single Flask website with one persistent left sidebar. AI vision and hardware features are integrated as tabs in one workspace; there are no separate embedded websites.

## Run on Windows
1. Extract the ZIP and open this folder in VS Code.
2. In the VS Code terminal, run:
   `py -m pip install -r requirements.txt`
3. Copy `.env.example` to `.env` and add your Gemini API key.
4. Run:
   `py app.py`
5. Open `http://127.0.0.1:5000` in desktop Chrome.

## Sidebar tabs
- Overview
- AI Camera
- Object Recognition
- Text Reader
- Scene Description
- Obstacle Monitor
- Directional Scan
- Sensor Data
- Alert History

## Hardware
Connect Arduino Uno over USB. Close Arduino IDE Serial Monitor first. The sketch sends JSON at 9600 baud. Current pins: front HC-SR04 D6/D7; angled HC-SR04 D8/D9; active buzzer D11; MQ-2 AO A0; optional SG90 signal D5. `SERVO_INSTALLED` remains false until the servo is physically installed and the sketch is updated.

## Notes
- Camera requires localhost or HTTPS and browser permission.
- Gemini API key stays in `.env`; do not share it or commit it.
- Web Serial works in supported desktop Chrome/Edge browsers.
- This is an experimental student prototype, not a certified mobility aid or life-safety device.
