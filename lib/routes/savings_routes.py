"""
iWallet — Savings Routes
Track savings goals with progress indicators.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, doc_to_dict, docs_to_list, timestamp, bump_version
from lib.validators import validate_required, validate_amount, validate_status, sanitize_string

savings_bp = Blueprint('savings', __name__, url_prefix='/api/savings')


@savings_bp.route('', methods=['GET'])
@require_auth
def get_savings():
    """Get all savings goals."""
    col = get_user_subcollection(g.username, 'savings')
    docs = col.order_by('created_at', direction='DESCENDING').stream()
    savings = docs_to_list(docs)
    return jsonify({'savings': savings}), 200


@savings_bp.route('', methods=['POST'])
@require_auth
def create_savings():
    """Create a new savings goal."""
    data = request.get_json(silent=True) or {}

    valid, err = validate_required(data, ['name', 'target_amount'])
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_amount(data['target_amount'])
    if not valid:
        return jsonify({'error': err}), 400

    savings_data = {
        'name': sanitize_string(data['name'], 100),
        'target_amount': round(float(data['target_amount']), 2),
        'current_amount': round(float(data.get('current_amount', 0)), 2),
        'status': 'active',
        'deadline': data.get('deadline'),
        'created_at': timestamp(),
    }

    col = get_user_subcollection(g.username, 'savings')
    client_id = data.get('client_id')
    if client_id:
        doc_ref = col.document(client_id)
        if doc_ref.get().exists:
            savings_data['id'] = client_id
            return jsonify({'message': 'Savings already synced', 'savings': savings_data}), 200
        doc_ref.set(savings_data)
        savings_data['id'] = client_id
    else:
        _, doc_ref = col.add(savings_data)
        savings_data['id'] = doc_ref.id

    bump_version(g.username, 'savings')
    return jsonify({'message': 'Savings goal created', 'savings': savings_data}), 201


@savings_bp.route('/<savings_id>', methods=['PUT'])
@require_auth
def update_savings(savings_id):
    """Update a savings goal (amount, status, etc.)."""
    data = request.get_json(silent=True) or {}

    col = get_user_subcollection(g.username, 'savings')
    doc_ref = col.document(savings_id)

    doc = doc_ref.get()
    if not doc.exists:
        return jsonify({'error': 'Savings goal not found'}), 404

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
                    return jsonify({'message': 'Update ignored (conflict)', 'savings': doc_to_dict(doc)}), 200
        except Exception:
            pass

    update_data = {}

    if 'name' in data:
        update_data['name'] = sanitize_string(data['name'], 100)
    if 'target_amount' in data:
        valid, err = validate_amount(data['target_amount'])
        if not valid:
            return jsonify({'error': err}), 400
        update_data['target_amount'] = round(float(data['target_amount']), 2)
    if 'current_amount' in data:
        update_data['current_amount'] = round(float(data.get('current_amount', 0)), 2)
    if 'status' in data:
        valid, err = validate_status(data['status'], ('active', 'completed'))
        if not valid:
            return jsonify({'error': err}), 400
        update_data['status'] = data['status']
    if 'deadline' in data:
        update_data['deadline'] = data['deadline']

    if not update_data:
        return jsonify({'error': 'No fields to update'}), 400

    update_data['updated_at'] = timestamp()
    doc_ref.update(update_data)

    bump_version(g.username, 'savings')
    updated = doc_to_dict(doc_ref.get())
    return jsonify({'message': 'Savings goal updated', 'savings': updated}), 200


@savings_bp.route('/<savings_id>', methods=['DELETE'])
@require_auth
def delete_savings(savings_id):
    """Delete a savings goal."""
    col = get_user_subcollection(g.username, 'savings')
    doc_ref = col.document(savings_id)

    doc = doc_ref.get()
    data = request.get_json(silent=True) or {}
    if not doc.exists:
        return jsonify({'error': 'Savings goal not found'}), 404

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
    bump_version(g.username, 'savings')
    return jsonify({'message': 'Savings goal deleted'}), 200
