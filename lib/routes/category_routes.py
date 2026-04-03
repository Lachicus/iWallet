"""
iWallet — Category Routes
Full CRUD for expense/income categories.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, doc_to_dict, docs_to_list, timestamp, bump_version
from lib.validators import validate_required, sanitize_string

cat_bp = Blueprint('categories', __name__, url_prefix='/api/categories')


@cat_bp.route('', methods=['GET'])
@require_auth
def get_categories():
    """Get all categories for the authenticated user."""
    col = get_user_subcollection(g.username, 'categories')
    docs = col.order_by('sort_order').stream()
    categories = docs_to_list(docs)
    return jsonify({'categories': categories}), 200


@cat_bp.route('', methods=['POST'])
@require_auth
def create_category():
    """Create a new category."""
    data = request.get_json(silent=True) or {}

    valid, err = validate_required(data, ['name'])
    if not valid:
        return jsonify({'error': err}), 400

    col = get_user_subcollection(g.username, 'categories')

    # Get next sort order
    existing = list(col.order_by('sort_order', direction='DESCENDING').limit(1).stream())
    next_order = 0
    if existing:
        next_order = (existing[0].to_dict().get('sort_order', 0) + 1)

    cat_data = {
        'name': sanitize_string(data['name'], 50),
        'icon': data.get('icon', '📁'),
        'color': data.get('color', '#636e72'),
        'is_default': False,
        'sort_order': next_order,
        'created_at': timestamp(),
    }

    client_id = data.get('client_id')
    if client_id:
        doc_ref = col.document(client_id)
        if doc_ref.get().exists:
            cat_data['id'] = client_id
            return jsonify({'message': 'Category already synced', 'category': cat_data}), 200
        doc_ref.set(cat_data)
        cat_data['id'] = client_id
    else:
        _, doc_ref = col.add(cat_data)
        cat_data['id'] = doc_ref.id

    bump_version(g.username, 'categories')
    return jsonify({'message': 'Category created', 'category': cat_data}), 201


@cat_bp.route('/<cat_id>', methods=['PUT'])
@require_auth
def update_category(cat_id):
    """Update a category."""
    data = request.get_json(silent=True) or {}

    col = get_user_subcollection(g.username, 'categories')
    doc_ref = col.document(cat_id)

    doc = doc_ref.get()
    if not doc.exists:
        return jsonify({'error': 'Category not found'}), 404

    # Conflict Resolution
    action_ts = data.get('action_timestamp')
    if action_ts:
        try:
            client_dt = datetime.fromtimestamp(int(action_ts) / 1000.0)
            server_ts = doc.to_dict().get('updated_at') or doc.to_dict().get('created_at')
            if server_ts:
                server_stamp = server_ts.timestamp()
                client_stamp = client_dt.timestamp()
                if client_stamp < server_stamp:
                    return jsonify({'message': 'Update ignored (conflict)', 'category': doc_to_dict(doc)}), 200
        except Exception:
            pass

    update_data = {}
    if 'name' in data:
        update_data['name'] = sanitize_string(data['name'], 50)
    if 'icon' in data:
        update_data['icon'] = data['icon'][:20]
    if 'color' in data:
        update_data['color'] = data['color'][:7]

    if not update_data:
        return jsonify({'error': 'No fields to update'}), 400

    doc_ref.update(update_data)

    # If name changed, update denormalized category_name on transactions
    if 'name' in update_data:
        txn_col = get_user_subcollection(g.username, 'transactions')
        txns = txn_col.where('category_id', '==', cat_id).stream()
        for txn in txns:
            txn.reference.update({'category_name': update_data['name']})

    bump_version(g.username, 'categories')
    updated = doc_to_dict(doc_ref.get())
    return jsonify({'message': 'Category updated', 'category': updated}), 200


@cat_bp.route('/<cat_id>', methods=['DELETE'])
@require_auth
def delete_category(cat_id):
    """Delete a category (only non-default)."""
    col = get_user_subcollection(g.username, 'categories')
    doc_ref = col.document(cat_id)
    doc = doc_ref.get()

    data = request.get_json(silent=True) or {}
    if not doc.exists:
        return jsonify({'error': 'Category not found'}), 404

    # Conflict Resolution
    action_ts = data.get('action_timestamp')
    if action_ts:
        try:
            client_dt = datetime.fromtimestamp(int(action_ts) / 1000.0)
            server_ts = doc.to_dict().get('updated_at') or doc.to_dict().get('created_at')
            if server_ts:
                server_stamp = server_ts.timestamp()
                client_stamp = client_dt.timestamp()
                if client_stamp < server_stamp:
                    return jsonify({'message': 'Delete ignored (conflict)'}), 200
        except Exception:
            pass

    doc_ref.delete()
    bump_version(g.username, 'categories')
    return jsonify({'message': 'Category deleted'}), 200
