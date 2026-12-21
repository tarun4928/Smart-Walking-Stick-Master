
import os
import re
import base64
from pathlib import Path

from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types


# ==========================================
# 1. LOAD ENVIRONMENT VARIABLES
# ==========================================

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"

load_dotenv(dotenv_path=ENV_FILE, override=False)

API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024


# ==========================================
# 2. AI INSTRUCTIONS
# ==========================================

PROMPTS = {

    "objects": """
    You are an image-understanding assistant for a blind or
    low-vision person.

    Identify visible objects, including everyday objects.

    Give a concise list containing:
    - Object name
    - Approximate position: left, centre or right
    - Useful visible characteristics

    Do not guess uncertain objects.
    Do not claim exact distances or that a route is safe.
    Do not identify people or infer personal attributes.
    """,

    "text": """
    You are an OCR assistant for a blind or low-vision person.

    Carefully transcribe all visible text in:
    - Signs
    - Labels
    - Boards
    - Notices
    - Packaging

    Preserve line breaks and reading order where possible.
    Do not invent missing characters.
    Mark unclear words as [unclear].

    If no readable text exists, say so.
    """,

    "describe": """
    You are an accessibility assistant for a blind or
    low-vision person.

    Describe the visible surroundings in short,
    useful sentences.

    Include:
    - Overall scene
    - Important objects
    - Approximate object positions
    - Relevant environmental details

    State uncertainty where necessary.
    Do not claim exact distances or that a path is safe.
    Do not advise crossing roads.
    Do not identify people or infer personal attributes.
    """
}


# ==========================================
# 3. MAIN WEBSITE
# ==========================================

@app.route("/")
def home():
    return render_template("index.html")


# Compatibility routes
@app.route("/vision")
def vision():
    return render_template("index.html")


@app.route("/hardware")
def hardware():
    return render_template("index.html")


# ==========================================
# 4. API STATUS CHECK
# ==========================================

@app.route("/api/status")
def status():

    return jsonify({
        "gemini_configured": bool(API_KEY),
        "model": MODEL,
        "env_file_found": ENV_FILE.is_file()
    })


# ==========================================
# 5. GEMINI AI ANALYSIS
# ==========================================

@app.route("/api/analyze", methods=["POST"])
def analyze():

    # Check API key
    if not API_KEY:
        return jsonify({
            "error": (
                "Gemini API key is not configured. "
                "Check the .env file beside app.py."
            )
        }), 503

    # Read request
    data = request.get_json(silent=True) or {}

    task = data.get("task")

    if task not in PROMPTS:
        return jsonify({
            "error": "Invalid analysis type."
        }), 400

    # Read captured image
    image = data.get("image", "")

    if not isinstance(image, str):
        return jsonify({
            "error": "Invalid image data."
        }), 400

    match = re.fullmatch(
        r"data:(image/(?:jpeg|png|webp));base64,(.+)",
        image,
        re.S
    )

    if not match:
        return jsonify({
            "error": "Capture an image first."
        }), 400

    mime_type, encoded_image = match.groups()

    # Decode image
    try:
        image_bytes = base64.b64decode(
            encoded_image,
            validate=True
        )

    except Exception:
        return jsonify({
            "error": "Could not decode the image. Capture it again."
        }), 400

    if len(image_bytes) > 5 * 1024 * 1024:
        return jsonify({
            "error": "Image too large. Please capture another image."
        }), 413

    # Send image to Gemini
    try:

        client = genai.Client(api_key=API_KEY)

        response = client.models.generate_content(
            model=MODEL,

            contents=[
                PROMPTS[task],

                types.Part.from_bytes(
                    data=image_bytes,
                    mime_type=mime_type
                )
            ],

            config=types.GenerateContentConfig(
                temperature=0.1,
                max_output_tokens=500
            )
        )

        result = (response.text or "").strip()

        if not result:
            return jsonify({
                "error": "Gemini returned an empty response. Try again."
            }), 502

        return jsonify({
            "result": result
        })

    except Exception as error:

        # Technical details appear only in VS Code terminal.
        print("Gemini API error:", type(error).__name__, str(error))

        return jsonify({
            "error": (
                "Gemini analysis failed. Check your API key, "
                "model availability and API quota. "
                "See the VS Code terminal for details."
            )
        }), 502


# ==========================================
# 6. ERROR HANDLING
# ==========================================

@app.errorhandler(413)
def file_too_large(error):

    return jsonify({
        "error": "Image is too large. Capture a smaller image."
    }), 413


# ==========================================
# 7. START FLASK SERVER
# ==========================================

if __name__ == "__main__":

    print("-----------------------------------")
    print("SMART WALKING STICK MASTER WEBSITE")
    print("-----------------------------------")

    print("Environment file found:", ENV_FILE.is_file())
    print("Gemini API configured:", bool(API_KEY))
    print("Gemini model:", MODEL)

    print("-----------------------------------")

    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", "5000")),
        debug=False
    )
