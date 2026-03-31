"""
iWallet — Input Validators
Reusable validation helpers for API request data.
"""

import re
from datetime import datetime


def validate_required(data, fields):
    """
    Check that all required fields are present and non-empty in data dict.
    Returns (True, None) if valid, or (False, error_message) if invalid.
    """
    missing = [f for f in fields if not data.get(f)]
    if missing:
        return False, f"Missing required fields: {', '.join(missing)}"
    return True, None


def validate_username(username):
    """
    Validate username format.
    Rules: 3-20 chars, alphanumeric + underscores only.
    """
    if not username or not isinstance(username, str):
        return False, "Username is required"
    if len(username) < 3:
        return False, "Username must be at least 3 characters"
    if len(username) > 20:
        return False, "Username must be at most 20 characters"
    if not re.match(r'^[a-zA-Z0-9_]+$', username):
        return False, "Username can only contain letters, numbers, and underscores"
    return True, None


def validate_passcode(passcode):
    """
    Validate passcode format.
    Rules: 4-32 characters.
    """
    if not passcode or not isinstance(passcode, str):
        return False, "Passcode is required"
    if len(passcode) < 4:
        return False, "Passcode must be at least 4 characters"
    if len(passcode) > 32:
        return False, "Passcode must be at most 32 characters"
    return True, None


def validate_amount(amount):
    """Validate a monetary amount (must be positive number)."""
    try:
        amount = float(amount)
        if amount <= 0:
            return False, "Amount must be greater than 0"
        if amount > 999999999:
            return False, "Amount is too large"
        return True, None
    except (TypeError, ValueError):
        return False, "Amount must be a valid number"


def validate_month_key(month_key):
    """Validate month key format (YYYY-MM)."""
    if not month_key or not isinstance(month_key, str):
        return False, "Month key is required"
    try:
        datetime.strptime(month_key, '%Y-%m')
        return True, None
    except ValueError:
        return False, "Month key must be in YYYY-MM format"


def validate_transaction_type(txn_type):
    """Validate transaction type."""
    if txn_type not in ('expense', 'income', 'savings'):
        return False, "Transaction type must be 'expense', 'income', or 'savings'"
    return True, None


def validate_loan_category(category):
    """Validate loan category."""
    if category not in ('credit_card', 'loan_app', 'person'):
        return False, "Category must be 'credit_card', 'loan_app', or 'person'"
    return True, None


def validate_status(status, valid_values):
    """Validate a status field against allowed values."""
    if status not in valid_values:
        return False, f"Status must be one of: {', '.join(valid_values)}"
    return True, None


def sanitize_string(value, max_length=200):
    """Sanitize a string input by stripping and truncating."""
    if not isinstance(value, str):
        return ''
    return value.strip()[:max_length]
