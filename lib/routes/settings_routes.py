"""
iWallet — Settings Routes
User preferences and data management.
"""

from flask import Blueprint, request, jsonify, g
from lib.middleware import require_auth
from lib.firestore_client import get_user_ref, timestamp, bump_version

settings_bp = Blueprint('settings', __name__, url_prefix='/api/settings')


@settings_bp.route('', methods=['GET'])
@require_auth
def get_settings():
    """Get current user settings."""
    user_ref = get_user_ref(g.username)
    doc = user_ref.get()

    if not doc.exists:
        return jsonify({'error': 'User not found'}), 404

    data = doc.to_dict()
    settings = {
        'username': g.username,
        'display_name': data.get('display_name', g.username),
        'theme': data.get('theme', 'dark'),
        'currency': data.get('currency', 'PHP'),
        'privacy_enabled': data.get('privacy_enabled', False),
        'show_percent': data.get('show_percent', False),
    }

    return jsonify({'settings': settings}), 200


@settings_bp.route('', methods=['PUT'])
@require_auth
def update_settings():
    """Update user settings."""
    data = request.get_json(silent=True) or {}

    user_ref = get_user_ref(g.username)
    if not user_ref.get().exists:
        return jsonify({'error': 'User not found'}), 404

    update_data = {}

    if 'display_name' in data:
        name = (data['display_name'] or '').strip()[:50]
        if name:
            update_data['display_name'] = name

    if 'theme' in data:
        if data['theme'] in ('light', 'dark'):
            update_data['theme'] = data['theme']
        else:
            return jsonify({'error': "Theme must be 'light' or 'dark'"}), 400

    if 'currency' in data:
        update_data['currency'] = (data['currency'] or 'PHP').strip().upper()[:3]

    if 'privacy_enabled' in data:
        update_data['privacy_enabled'] = bool(data['privacy_enabled'])

    if 'show_percent' in data:
        update_data['show_percent'] = bool(data['show_percent'])

    if not update_data:
        return jsonify({'error': 'No fields to update'}), 400

    update_data['updated_at'] = timestamp()
    user_ref.update(update_data)
    bump_version(g.username, 'settings')

    return jsonify({'message': 'Settings updated', 'settings': update_data}), 200


@settings_bp.route('/reset', methods=['POST'])
@require_auth
def reset_data():
    """Reset all user data (transactions, categories, etc.) — keeps account."""
    data = request.get_json(silent=True) or {}
    confirm = data.get('confirm', False)

    if not confirm:
        return jsonify({'error': 'Please confirm data reset by setting confirm: true'}), 400

    user_ref = get_user_ref(g.username)

    # Delete all subcollections
    subcollections = ['transactions', 'categories', 'salary', 'savings', 'loans']
    for sub_name in subcollections:
        col = user_ref.collection(sub_name)
        docs = col.stream()
        for doc in docs:
            doc.reference.delete()

    # Re-seed default categories
    from lib.routes.auth_routes import DEFAULT_CATEGORIES
    cat_col = user_ref.collection('categories')
    for cat in DEFAULT_CATEGORIES:
        cat_col.add({**cat, 'created_at': timestamp()})

    return jsonify({'message': 'All data has been reset'}), 200
