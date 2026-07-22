import os
import json
import fitz  # PyMuPDF
from utils import find_sequence_coordinates, run_local_print_checks

def create_test_pdf(filename="test.pdf"):
    """
    Creates a simple PDF file with known spelling, grammar, and typography
    errors to test our extraction and analysis routines.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842) # A4 size
    
    # Icelandic text containing:
    # 1. Corrupted characters: HÃ©r vantar Ã° (should be: Hér vantar ð)
    # 2. Numerical range hyphen: 2024-2025 (should be: 2024–2025)
    # 3. Double space: double  space
    # 4. Straight double quotes: "straight quotes" (should be „smart quotes“)
    text_content = (
        "HÃ©r er prufa fyrir LESMUNDUR proofreader.\n"
        "Ãžessi texti er skrifaður til að prófa kerfið.\n"
        "Verkefnið stendur yfir á tímabilinu 2024-2025 og er mjög mikilvægt.\n"
        "Here is a sentence with a double  space and \"straight double quotes\"."
    )
    
    # Insert text on page (using standard helvetica font)
    # Note: Inserting corrupted characters directly is perfect for simulation
    rect = fitz.Rect(50, 50, 550, 300)
    page.insert_textbox(rect, text_content, fontsize=12, fontname="helv")
    
    doc.save(filename)
    doc.close()
    print(f"Created sample test PDF: {filename}")

def run_tests():
    test_pdf = "test.pdf"
    create_test_pdf(test_pdf)
    
    print("\n--- Running Verification Tests ---")
    
    # 1. Test PyMuPDF parsing and rendering
    doc = fitz.open(test_pdf)
    assert len(doc) == 1, "PDF should have 1 page"
    page = doc[0]
    
    text = page.get_text()
    words = page.get_text("words")
    
    print(f"Extracted page text:\n{text}")
    print(f"Extracted {len(words)} words.")
    
    # 2. Test Local Print Checker Heuristics
    errors = run_local_print_checks(text)
    print(f"\nDetected {len(errors)} typography/encoding issues:")
    for i, err in enumerate(errors):
        print(f"  {i+1}. Type: {err['error_type']} | Severity: {err['severity']}")
        print(f"     Original: '{err['original_text']}'")
        print(f"     Correction: '{err['suggested_correction']}'")
        print(f"     Explanation: {err['explanation']}")
        
    # Check that we found the double spaces
    assert any(err['error_type'] == 'typography' and 'consecutive' in err['explanation'] for err in errors), "Should detect double spaces"
    # Check that we found straight quotes
    assert any('straight quotes' in err['explanation'].lower() for err in errors), "Should detect straight quotes"
    # Check that we found range dashes
    assert any('numerical range' in err['explanation'].lower() for err in errors), "Should detect range hyphen"
    # Check that we found corrupted characters
    assert any('Encoding corruption' in err['explanation'] for err in errors), "Should detect corrupted UTF-8 chars"

    # 3. Test sliding window coordinate mapper
    print("\nTesting coordinate mapping:")
    # Let's search for "2024-2025" in the words coordinates
    target_phrase = "2024-2025"
    rects = find_sequence_coordinates(words, target_phrase)
    
    print(f"Coordinates for '{target_phrase}': {rects}")
    assert len(rects) > 0, "Should map coordinates successfully for target phrase"
    
    # Check bounds are valid numbers
    rect = rects[0]
    assert rect['x0'] > 0 and rect['y0'] > 0, "Coordinates should be greater than zero"
    assert rect['x1'] > rect['x0'] and rect['y1'] > rect['y0'], "Coordinates rect should be valid"
    
    # Clean up test file
    os.remove(test_pdf)
    
    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY! 🎉")

if __name__ == "__main__":
    run_tests()
