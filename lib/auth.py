"""
iWallet — Authentication Utilities
Handles JWT token creation/validation and password hashing.
"""

import datetime
import jwt
import bcrypt
from config import Config


def hash_passcode(passcode):
    """Hash a passcode using bcrypt."""
    return bcrypt.hashpw(passcode.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')


def verify_passcode(passcode, hashed):
    """Verify a passcode against its bcrypt hash."""
    return bcrypt.checkpw(passcode.encode('utf-8'), hashed.encode('utf-8'))


def create_token(username):
    """
    Create a JWT token for the given username.
    Token expires after Config.JWT_EXPIRY_DAYS (default 30 days).
    """
    now = datetime.datetime.now(datetime.timezone.utc)
    payload = {
        'sub': username,
        'iat': now,
        'exp': now + datetime.timedelta(days=Config.JWT_EXPIRY_DAYS)
    }
    return jwt.encode(payload, Config.JWT_SECRET, algorithm=Config.JWT_ALGORITHM)


def decode_token(token):
    """
    Decode and validate a JWT token.
    Returns the payload dict if valid.
    Raises jwt.ExpiredSignatureError or jwt.InvalidTokenError on failure.
    """
    return jwt.decode(
        token,
        Config.JWT_SECRET,
        algorithms=[Config.JWT_ALGORITHM]
    )


def get_token_remaining_days(token):
    """Get the number of days remaining before a token expires."""
    try:
        payload = decode_token(token)
        exp = datetime.datetime.fromtimestamp(
            payload['exp'], tz=datetime.timezone.utc
        )
        now = datetime.datetime.now(datetime.timezone.utc)
        delta = exp - now
        return delta.days
    except Exception:
        return 0
