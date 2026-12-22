import os, re, base64
from flask import Flask, render_template, request, jsonify, send_from_directory
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024
MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
PROMPTS = {
 "objects": ("You are an image-understanding assistant for a blind or low-vision person. Identify the visible objects, including less common everyday objects. Give a concise list with each object's name and approximate image position (left, centre, right; foreground/background only when clear). Mention useful visible attributes. Do not guess; mark uncertainty. Do not claim exact distance or that a route is safe. Do not identify people or infer personal attributes."),
 "text": ("You are an OCR assistant for a blind or low-vision person. Carefully transcribe all visible text in signs, labels, boards, notices and packaging. Preserve line breaks and reading order where possible. Do not correct spelling or invent missing characters. Mark unclear words as [unclear]. If no text is readable, say so."),
 "describe": ("You are an accessibility assistant for a blind or low-vision person. Describe the visible surroundings in short useful sentences. Start with the overall scene and relevant objects, then their approximate positions. State uncertainty. Do not claim exact distances, that a path is clear or safe, or advise crossing a road. Do not identify people or infer personal attributes.")
}
@app.get("/")
def home(): return render_template("index.html")

@app.get("/vision")
def vision(): return render_template("index.html")

@app.get("/hardware")
def hardware(): return render_template("index.html")
@app.get("/api/status")
def status(): return jsonify(gemini_configured=bool(os.getenv("GEMINI_API_KEY")), model=MODEL)
@app.post("/api/analyze")
def analyze():
 key=os.getenv("GEMINI_API_KEY", "").strip()
 if not key: return jsonify(error="Gemini API key is not configured. Add GEMINI_API_KEY to your .env file, save it, and restart the server."),503
 data=request.get_json(silent=True) or {}; task=data.get("task")
 if task not in PROMPTS: return jsonify(error="Unknown analysis type. Choose objects, text or describe."),400
 image=data.get("image","")
 match=re.fullmatch(r"data:(image/(?:jpeg|png|webp));base64,(.+)",image,re.S) if isinstance(image,str) else None
 if not match: return jsonify(error="Capture an image first (JPEG, PNG or WebP)."),400
 mime,encoded=match.groups()
 try: raw=base64.b64decode(encoded,validate=True)
 except Exception: return jsonify(error="The captured image could not be decoded. Please capture it again."),400
 if len(raw)>5*1024*1024: return jsonify(error="Image is too large. Capture a new image and try again."),413
 try:
  client=genai.Client(api_key=key)
  response=client.models.generate_content(model=MODEL,contents=[PROMPTS[task],types.Part.from_bytes(data=raw,mime_type=mime)],config=types.GenerateContentConfig(temperature=0.1,max_output_tokens=500))
  answer=(response.text or "").strip()
  if not answer: return jsonify(error="The AI returned an empty result. Try a clearer image."),502
  return jsonify(result=answer)
 except Exception as exc:
  print("Gemini API error:",type(exc).__name__,str(exc))
  return jsonify(error="Gemini could not analyse the image. Check your API key, model availability and quota. See the VS Code terminal for the technical error."),502
@app.errorhandler(413)
def too_large(_error): return jsonify(error="Image is too large. Capture a smaller image."),413
if __name__=="__main__": app.run(host="0.0.0.0",port=int(os.getenv("PORT","5000")),debug=False)
