"""Phone-number normalization and validation (Indian numbers first)."""
import re


def normalize_phone(raw: str) -> str:
    """Normalize a phone number to ``+<digits>`` form.

    Rules (build contract): strip spaces/dashes/parentheses; a bare 10-digit
    Indian number becomes +91XXXXXXXXXX; a leading 0 trunk is dropped;
    otherwise keep +<digits>. Raises ValueError unless 10-15 digits remain.
    """
    if raw is None:
        raise ValueError("Phone number is required")
    cleaned = re.sub(r"[\s\-()]", "", str(raw).strip())
    if not cleaned:
        raise ValueError("Phone number is required")
    if cleaned.startswith("+"):
        digits = cleaned[1:]
    elif cleaned.startswith("00"):
        digits = cleaned[2:]
    else:
        digits = cleaned
        if len(digits) == 11 and digits.startswith("0"):
            digits = digits[1:]  # drop trunk 0 -> 10-digit Indian number
        if len(digits) == 10:
            digits = "91" + digits
        elif len(digits) == 12 and digits.startswith("91"):
            pass  # already country-code prefixed
    if not digits.isdigit() or not (10 <= len(digits) <= 15):
        raise ValueError("Enter a valid phone number (10-15 digits)")
    return "+" + digits
