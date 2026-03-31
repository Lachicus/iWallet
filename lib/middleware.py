"""
iWallet — Authentication Middleware
Provides the @require_auth decorator for protecting API routes.
"""

from functools import wraps
from flask import request, jsonify, g
from lib.auth import decode_token
import jwt as pyjwt


def require_auth(f):
    """
    Decorator that validates the JWT token from the Authorization header.
    On success, sets g.username to the authenticated user's username.
    On failure, returns 401 JSON response.
    """
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization', '')

        if not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Missing or invalid Authorization header'}), 401

        token = auth_header.split(' ', 1)[1]

        try:
            payload = decode_token(token)
            g.username = payload['sub']
        except pyjwt.ExpiredSignatureError:
            return jsonify({'error': 'Token has expired', 'code': 'TOKEN_EXPIRED'}), 401
        except pyjwt.InvalidTokenError:
            return jsonify({'error': 'Invalid token'}), 401

        return f(*args, **kwargs)

    return decorated
