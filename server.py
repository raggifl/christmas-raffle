import os
import uuid
import json
import logging
from typing import List, Literal, Optional
from fastapi import FastAPI, UploadFile, File, Form, Header, HTTPException, status
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from utils import find_sequence_coordinates, run_local_print_checks

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("pdf_proofreader")

app = FastAPI(title="PDF Print-Ready Proofreader")

# Base directory for static files and rendering
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
RENDERS_DIR = os.path.join(STATIC_DIR, "renders")

os.makedirs(RENDERS_DIR, exist_ok=True)

# Mount static files to serve the frontend and rendered images
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Root path redirects or serves index.html
@app.get("/")
def read_root():
    # Return index.html from static
    index_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_path):
        from fastapi.responses import FileResponse
        return FileResponse(index_path)
    return {"message": "PDF Proofreader Backend. Frontend files missing under static/"}

class DocumentMetadata(BaseModel):
    id: str
    filename: str
    total_pages: int
    pages: list

# Endpoint to upload PDF
@app.post("/api/upload")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must be a PDF."
        )
    
    doc_id = str(uuid.uuid4())
    doc_dir = os.path.join(RENDERS_DIR, doc_id)
    os.makedirs(doc_dir, exist_ok=True)
    
    try:
        # Save uploaded PDF to a temporary file
        pdf_bytes = await file.read()
        
        # Import PyMuPDF dynamically to make sure the app starts even if import is slow
        import fitz
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        
        total_pages = len(doc)
        pages_meta = []
        pages_data = []
        
        for i in range(total_pages):
            page = doc[i]
            page_num = i + 1
            
            # Render page as PNG image
            # Matrix(2, 2) scales DPI to 144 for crisp high-res display on screen
            zoom = 2
            mat = fitz.Matrix(zoom, zoom)
            pix = page.get_pixmap(matrix=mat)
            
            img_filename = f"page_{page_num}.png"
            img_path = os.path.join(doc_dir, img_filename)
            pix.save(img_path)
            
            # Extract layout data
            text = page.get_text()
            words = page.get_text("words") # coordinates and text of each word
            
            rect = page.rect # page dimensions
            width, height = rect.width, rect.height
            
            # Add to lists
            pages_meta.append({
                "page_num": page_num,
                "image_url": f"/static/renders/{doc_id}/{img_filename}",
                "width": width,
                "height": height
            })
            
            pages_data.append({
                "page_num": page_num,
                "text": text,
                "words": words,
                "width": width,
                "height": height
            })
            
        doc.close()
        
        # Save page layout and coordinate data to json file
        data_path = os.path.join(doc_dir, "data.json")
        with open(data_path, "w", encoding="utf-8") as f:
            json.dump({"pages": pages_data}, f, ensure_ascii=False, indent=2)
            
        return {
            "id": doc_id,
            "filename": file.filename,
            "total_pages": total_pages,
            "pages": pages_meta
        }
        
    except Exception as e:
        logger.exception("Error processing PDF upload:")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process PDF: {str(e)}"
        )

# Schema for Gemini proofreading response
class GeminiError(BaseModel):
    original_text: str = Field(description="The exact text block, phrase, or sentence from the input that has the spelling or grammar error. Must match exactly.")
    suggested_correction: str = Field(description="The corrected version of the text.")
    error_type: Literal['spelling', 'grammar', 'punctuation', 'style'] = Field(description="Type of error.")
    severity: Literal['critical', 'warning', 'info'] = Field(description="Severity of the error.")
    explanation: str = Field(description="A brief explanation of the error and correction in the same language as the text (English or Icelandic).")

# Request schema for proofread endpoint
class ProofreadRequest(BaseModel):
    language: Literal['english', 'icelandic', 'auto'] = 'auto'
    gemini_key: Optional[str] = None

@app.post("/api/document/{doc_id}/page/{page_num}/proofread")
async def proofread_page(
    doc_id: str,
    page_num: int,
    req: ProofreadRequest
):
    doc_dir = os.path.join(RENDERS_DIR, doc_id)
    data_path = os.path.join(doc_dir, "data.json")
    
    if not os.path.exists(data_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found."
        )
        
    try:
        with open(data_path, "r", encoding="utf-8") as f:
            doc_data = json.load(f)
            
        # Get page data (0-indexed)
        if page_num < 1 or page_num > len(doc_data["pages"]):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid page number {page_num}."
            )
            
        page = doc_data["pages"][page_num - 1]
        text = page["text"]
        words = page["words"]
        
        errors = []
        
        # 1. Run local deterministic checks
        local_errors = run_local_print_checks(text)
        for err in local_errors:
            # Map local errors to coordinates
            rects = find_sequence_coordinates(words, err["original_text"])
            err["rects"] = rects
            err["source"] = "local"
            errors.append(err)
            
        # 2. Run Gemini proofreading if key is provided (or loaded in environment)
        gemini_key = req.gemini_key or os.getenv("GEMINI_API_KEY")
        
        if not gemini_key:
            # If no API key, return local errors and warning that Gemini was skipped
            return {
                "errors": errors,
                "gemini_checked": False,
                "message": "Spelling and grammar checked locally for print issues. Provide a Gemini API Key to enable complete grammatical checks."
            }
            
        # Call Gemini API
        if text.strip():
            try:
                # Lazy load Google GenAI packages to achieve instant server startup
                from google import genai
                from google.genai import types
                
                # Initialize Google GenAI client
                client = genai.Client(api_key=gemini_key)
                
                lang_instruction = "English or Icelandic"
                if req.language == 'english':
                    lang_instruction = "English"
                elif req.language == 'icelandic':
                    lang_instruction = "Icelandic"
                
                system_instruction = (
                    f"You are a professional print copyeditor and proofreader. "
                    f"You proofread text in {lang_instruction}. "
                    f"Analyze the text for spelling errors, grammar mistakes, incorrect punctuation, "
                    f"and stylistic issues. Note that print documents must have strict layout-friendly typography. "
                    f"Return a list of errors found in the text. If the text is correct and contains no errors, "
                    f"return an empty list. "
                    f"Do NOT return error entries for formatting characters or standard hyphenations, "
                    f"only write explanation in the document language ({lang_instruction})."
                )
                
                response = client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=text,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=list[GeminiError],
                        temperature=0.1 # Low temperature for consistent spelling/grammar checking
                    )
                )
                
                gemini_results = response.parsed
                
                if gemini_results:
                    for g_err in gemini_results:
                        # Convert Pydantic object to dict
                        err_dict = {
                            "original_text": g_err.original_text,
                            "suggested_correction": g_err.suggested_correction,
                            "error_type": g_err.error_type,
                            "severity": g_err.severity,
                            "explanation": g_err.explanation,
                            "source": "gemini"
                        }
                        # Map coordinates
                        rects = find_sequence_coordinates(words, g_err.original_text)
                        err_dict["rects"] = rects
                        errors.append(err_dict)
                        
            except Exception as gem_ex:
                logger.error(f"Gemini API check failed: {str(gem_ex)}")
                # We do not crash the request, just report the failure message and return local checks
                return {
                    "errors": errors,
                    "gemini_checked": False,
                    "message": f"Gemini check failed: {str(gem_ex)}. Local checks were performed successfully."
                }
                
        return {
            "errors": errors,
            "gemini_checked": True,
            "message": "Spelling, grammar, and layout checked successfully."
        }
        
    except Exception as e:
        logger.exception("Error during proofreading:")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Proofreading execution failed: {str(e)}"
        )
