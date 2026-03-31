"""
iWallet — Authentication Routes
Handles user registration, login, and token refresh.
"""

from flask import Blueprint, request, jsonify, g
from lib.auth import hash_passcode, verify_passcode, create_token, get_token_remaining_days
from lib.middleware import require_auth
from lib.firestore_client import get_user_ref, timestamp
from lib.validators import validate_username, validate_passcode

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

# Default categories seeded on registration
DEFAULT_CATEGORIES = [
    {'name': 'Transportation', 'icon': 'fa-bus', 'color': '#3498db', 'is_default': True, 'sort_order': 0},
    {'name': 'Groceries', 'icon': 'fa-shopping-cart', 'color': '#2ecc71', 'is_default': True, 'sort_order': 1},
    {'name': 'Food', 'icon': 'fa-utensils', 'color': '#e67e22', 'is_default': True, 'sort_order': 2},
    {'name': 'Beverages', 'icon': 'fa-coffee', 'color': '#9b59b6', 'is_default': True, 'sort_order': 3},
    {'name': 'Bills', 'icon': 'fa-bolt', 'color': '#e74c3c', 'is_default': True, 'sort_order': 4},
    {'name': 'Leisure', 'icon': 'fa-gamepad', 'color': '#1abc9c', 'is_default': True, 'sort_order': 5},
    {'name': 'Health', 'icon': 'fa-heartbeat', 'color': '#f39c12', 'is_default': True, 'sort_order': 6},
    {'name': 'Shopping', 'icon': 'fa-gift', 'color': '#e84393', 'is_default': True, 'sort_order': 7},
    {'name': 'Others', 'icon': 'fa-box', 'color': '#636e72', 'is_default': True, 'sort_order': 8},
]


@auth_bp.route('/register', methods=['POST'])
def register():
    """Register a new user with username + passcode."""
    data = request.get_json(silent=True) or {}
    username = (data.get('username') or '').strip().lower()
    passcode = data.get('passcode') or ''

    # Validate
    valid, err = validate_username(username)
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_passcode(passcode)
    if not valid:
        return jsonify({'error': err}), 400

    # Check if user exists
    user_ref = get_user_ref(username)
    if user_ref.get().exists:
        return jsonify({'error': 'Username already taken'}), 409

    # Create user document
    user_ref.set({
        'passcode_hash': hash_passcode(passcode),
        'display_name': username,
        'theme': 'dark',
        'currency': 'PHP',
        'privacy_enabled': False,
        'show_percent': False,
        'created_at': timestamp(),
        'updated_at': timestamp(),
    })

    # Seed default categories
    cat_collection = user_ref.collection('categories')
    for cat in DEFAULT_CATEGORIES:
        cat_collection.add({**cat, 'created_at': timestamp()})

    # Issue token
    token = create_token(username)

    return jsonify({
        'message': 'Registration successful',
        'token': token,
        'user': {
            'username': username,
            'display_name': username,
            'theme': 'dark',
            'currency': 'PHP',
            'privacy_enabled': False,
            'show_percent': False,
        }
    }), 201


@auth_bp.route('/login', methods=['POST'])
def login():
    """Authenticate user and return JWT token."""
    data = request.get_json(silent=True) or {}
    username = (data.get('username') or '').strip().lower()
    passcode = data.get('passcode') or ''

    if not username or not passcode:
        return jsonify({'error': 'Username and passcode are required'}), 400

    # Fetch user
    user_ref = get_user_ref(username)
    user_doc = user_ref.get()

    if not user_doc.exists:
        return jsonify({'error': 'Invalid username or passcode'}), 401

    user_data = user_doc.to_dict()

    # Verify passcode
    if not verify_passcode(passcode, user_data['passcode_hash']):
        return jsonify({'error': 'Invalid username or passcode'}), 401

    # Issue token
    token = create_token(username)

    return jsonify({
        'message': 'Login successful',
        'token': token,
        'user': {
            'username': username,
            'display_name': user_data.get('display_name', username),
            'theme': user_data.get('theme', 'dark'),
            'currency': user_data.get('currency', 'PHP'),
            'privacy_enabled': user_data.get('privacy_enabled', False),
            'show_percent': user_data.get('show_percent', False),
        }
    }), 200


@auth_bp.route('/refresh', methods=['POST'])
@require_auth
def refresh():
    """Refresh JWT token (must be authenticated)."""
    token = create_token(g.username)
    return jsonify({
        'message': 'Token refreshed',
        'token': token
    }), 200
