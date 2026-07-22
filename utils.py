import re
import string

# Dictionary of typical UTF-8 corruption patterns in PDFs (especially for Icelandic)
CORRUPTED_CHARS_MAP = {
    "Ã°": "ð",
    "Ã¾": "þ",
    "Ã¦": "æ",
    "Ã¶": "ö",
    "Ã¡": "á",
    "Ã©": "é",
    "Ã­": "í",
    "Ã³": "ó",
    "Ãº": "ú",
    "Ã½": "ý",
    "Ã": "Ð",
    "Ã": "Þ",
    "Ã": "Æ",
    "Ã": "Ö",
    "Ã": "Á",
    "Ã": "É",
    "Ã": "Í",
    "Ã": "Ó",
    "Ã": "Ú",
    "Ã": "Ý"
}

def clean_word(word: str) -> str:
    """
    Normalizes a word for comparison by lowering it and removing punctuation.
    """
    if not word:
        return ""
    # Lowercase and remove punctuation & quotes
    w = word.lower().strip()
    # Remove standard punctuation
    w = w.translate(str.maketrans("", "", string.punctuation + "“”„“»«'\"`-–—"))
    return w

def find_sequence_coordinates(page_words, original_text: str) -> list[dict]:
    """
    Given a list of words from PyMuPDF page.get_text("words"):
        word = (x0, y0, x1, y1, "word_text", block_no, line_no, word_no)
    And an original_text phrase containing an error, this function finds the matching
    sequence of words on the page and groups their coordinates into bounding boxes
    per line (to handle multi-line errors correctly).
    """
    if not original_text or not page_words:
        return []

    # Tokenize and clean original text
    target_tokens = [clean_word(t) for t in original_text.split() if clean_word(t)]
    if not target_tokens:
        return []

    n_target = len(target_tokens)
    best_match_indices = []
    best_match_score = 0  # number of matching tokens

    # Normalize page words
    cleaned_page_words = []
    for w in page_words:
        cleaned_page_words.append({
            'x0': w[0], 'y0': w[1], 'x1': w[2], 'y1': w[3],
            'text': w[4], 'clean': clean_word(w[4]),
            'line_no': w[6]
        })

    n_page = len(cleaned_page_words)
    if n_page == 0:
        return []

    # Slide a window across the page words to find the best match
    # We look for a sequence of length n_target (or slightly longer to account for formatting)
    # where the tokens match our target_tokens.
    for i in range(n_page - n_target + 1):
        score = 0
        match_indices = []
        target_idx = 0
        page_idx = i
        
        # Simple alignment matching
        while page_idx < n_page and target_idx < n_target:
            # If they match, increment score
            if cleaned_page_words[page_idx]['clean'] == target_tokens[target_idx]:
                score += 1
                match_indices.append(page_idx)
                target_idx += 1
                page_idx += 1
            else:
                # Allow minor skips in page words (e.g. hyphenation or symbol characters)
                # but limit skip to 1 word
                if page_idx + 1 < n_page and cleaned_page_words[page_idx + 1]['clean'] == target_tokens[target_idx]:
                    page_idx += 1  # skip current page word
                # Or allow skip in target (e.g. punctuation that was tokenized differently)
                elif target_idx + 1 < n_target and cleaned_page_words[page_idx]['clean'] == target_tokens[target_idx + 1]:
                    target_idx += 1 # skip target word
                else:
                    # Not a match, break window search
                    break
        
        if score > best_match_score:
            best_match_score = score
            best_match_indices = match_indices
            
        # If we got a perfect match, we can stop early
        if score == n_target:
            break

    # If we didn't find a decent match (at least 50% of tokens matching, or 1 token if total is 1), return empty
    min_required_score = max(1, int(n_target * 0.5))
    if best_match_score < min_required_score:
        # Fallback: search for direct substring of the word text if target is small
        joined_text = " ".join(target_tokens)
        # Try to find a single word or partial sequence
        for i, w in enumerate(cleaned_page_words):
            if joined_text in w['clean'] or w['clean'] in joined_text:
                best_match_indices = [i]
                break
        if not best_match_indices:
            return []

    # Group matching words by line number to create neat bounding boxes per line
    lines_dict = {}
    for idx in best_match_indices:
        w_data = cleaned_page_words[idx]
        l_no = w_data['line_no']
        if l_no not in lines_dict:
            lines_dict[l_no] = []
        lines_dict[l_no].append(w_data)

    rects = []
    for l_no, words in lines_dict.items():
        x0 = min(w['x0'] for w in words)
        y0 = min(w['y0'] for w in words)
        x1 = max(w['x1'] for w in words)
        y1 = max(w['y1'] for w in words)
        rects.append({
            'x0': x0,
            'y0': y0,
            'x1': x1,
            'y1': y1
        })
    return rects

def run_local_print_checks(text: str) -> list[dict]:
    """
    Runs deterministic print-ready checks on the text:
    - Double spaces
    - Straight quotes vs smart quotes
    - Ranges separated by standard hyphen instead of en-dash
    - Corrupted Icelandic character encodings
    """
    errors = []

    if not text:
        return errors

    # 1. Check for double/multiple spaces
    for match in re.finditer(r"[^\S\r\n]{2,}", text):
        start, end = match.start(), match.end()
        # Get context (up to 15 chars left and right)
        context_start = max(0, start - 15)
        context_end = min(len(text), end + 15)
        original_text = text[context_start:context_end]
        
        errors.append({
            "original_text": text[start:end],
            "suggested_correction": " ",
            "error_type": "typography",
            "severity": "info",
            "explanation": f"Multiple consecutive spaces detected (context: '...{text[start-5:end+5]}...'). Double spaces can cause spacing problems in print layouts."
        })

    # 2. Check for straight double quotes
    for match in re.finditer(r'"[^"\n]+"', text):
        start, end = match.start(), match.end()
        val = text[start:end]
        # In English: “...”
        # In Icelandic: „...“ or »...«
        # Suggest both depending on language
        errors.append({
            "original_text": val,
            "suggested_correction": val.replace('"', '“', 1)[:-1] + '”', # English style
            "error_type": "typography",
            "severity": "warning",
            "explanation": "Straight quotes '\"' detected. For print-ready layouts, use typographical smart quotes: “...” (English) or „...“/»...« (Icelandic)."
        })

    # 3. Check for range hyphens (e.g., 2004-2008 or 10-12)
    for match in re.finditer(r"\b\d+-\d+\b", text):
        start, end = match.start(), match.end()
        val = text[start:end]
        correction = val.replace('-', '–') # replace with en-dash
        errors.append({
            "original_text": val,
            "suggested_correction": correction,
            "error_type": "typography",
            "severity": "warning",
            "explanation": f"Hyphen '-' used in numerical range '{val}'. Use an en-dash '–' instead: '{correction}'."
        })

    # 4. Check for corrupted Icelandic UTF-8 characters (font/encoding corruption)
    # We scan for keys of CORRUPTED_CHARS_MAP
    for corruption, correction in CORRUPTED_CHARS_MAP.items():
        for match in re.finditer(re.escape(corruption), text):
            start, end = match.start(), match.end()
            context_start = max(0, start - 10)
            context_end = min(len(text), end + 10)
            context = text[context_start:context_end]
            
            errors.append({
                "original_text": corruption,
                "suggested_correction": correction,
                "error_type": "typography",
                "severity": "critical",
                "explanation": f"Encoding corruption detected: '{corruption}' instead of '{correction}' (context: '...{context}...'). This is a severe print layout font-encoding error."
            })

    return errors
