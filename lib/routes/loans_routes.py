"""
iWallet — Loans Routes
Track borrowed and lent money.
"""

from flask import Blueprint, request, jsonify, g
from datetime import datetime
from lib.middleware import require_auth
from lib.firestore_client import get_user_subcollection, doc_to_dict, docs_to_list, timestamp, bump_version
from lib.validators import (
    validate_required, validate_amount, validate_loan_category,
    validate_status, sanitize_string
)

loans_bp = Blueprint('loans', __name__, url_prefix='/api/loans')


@loans_bp.route('', methods=['GET'])
@require_auth
def get_loans():
    """Get all loans."""
    col = get_user_subcollection(g.username, 'loans')
    docs = col.order_by('created_at', direction='DESCENDING').stream()
    loans = docs_to_list(docs)
    return jsonify({'loans': loans}), 200


@loans_bp.route('', methods=['POST'])
@require_auth
def create_loan():
    """Create a new loan entry."""
    data = request.get_json(silent=True) or {}

    valid, err = validate_required(data, ['person_name', 'amount', 'category'])
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_amount(data['amount'])
    if not valid:
        return jsonify({'error': err}), 400

    valid, err = validate_loan_category(data['category'])
    if not valid:
        return jsonify({'error': err}), 400

    loan_data = {
        'person_name': sanitize_string(data['person_name'], 100),
        'amount': round(float(data['amount']), 2),
        'category': data['category'],
        'months': int(data.get('months', 1)),
        'payment_type': data.get('payment_type', 'manual'),
        'status': 'unpaid',
        'note': sanitize_string(data.get('note', ''), 200),
        'due_date': data.get('due_date'),
        'created_at': timestamp(),
    }

    col = get_user_subcollection(g.username, 'loans')
    client_id = data.get('client_id')
    if client_id:
        doc_ref = col.document(client_id)
        if doc_ref.get().exists:
            loan_data['id'] = client_id
            return jsonify({'message': 'Loan already synced', 'loan': loan_data}), 200
        doc_ref.set(loan_data)
        loan_data['id'] = client_id
    else:
        _, doc_ref = col.add(loan_data)
        loan_data['id'] = doc_ref.id

    bump_version(g.username, 'loans')
    return jsonify({'message': 'Loan created', 'loan': loan_data}), 201


@loans_bp.route('/<loan_id>', methods=['PUT'])
@require_auth
def update_loan(loan_id):
    """Update a loan entry."""
    data = request.get_json(silent=True) or {}

    col = get_user_subcollection(g.username, 'loans')
    doc_ref = col.document(loan_id)

    doc = doc_ref.get()
    if not doc.exists:
        return jsonify({'error': 'Loan not found'}), 404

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
                    return jsonify({'message': 'Update ignored (conflict)', 'loan': doc_to_dict(doc)}), 200
        except Exception:
            pass

    update_data = {}

    if 'person_name' in data:
        update_data['person_name'] = sanitize_string(data['person_name'], 100)
    if 'amount' in data:
        valid, err = validate_amount(data['amount'])
        if not valid:
            return jsonify({'error': err}), 400
        update_data['amount'] = round(float(data['amount']), 2)
    if 'category' in data:
        valid, err = validate_loan_category(data['category'])
        if not valid:
            return jsonify({'error': err}), 400
        update_data['category'] = data['category']
    if 'months' in data:
        update_data['months'] = int(data['months'])
    if 'payment_type' in data:
        update_data['payment_type'] = data['payment_type']
    if 'status' in data:
        valid, err = validate_status(data['status'], ('unpaid', 'paid'))
        if not valid:
            return jsonify({'error': err}), 400
        update_data['status'] = data['status']
    if 'note' in data:
        update_data['note'] = sanitize_string(data['note'], 200)
    if 'due_date' in data:
        update_data['due_date'] = data['due_date']

    if not update_data:
        return jsonify({'error': 'No fields to update'}), 400

    update_data['updated_at'] = timestamp()
    doc_ref.update(update_data)

    bump_version(g.username, 'loans')
    updated = doc_to_dict(doc_ref.get())
    return jsonify({'message': 'Loan updated', 'loan': updated}), 200


@loans_bp.route('/<loan_id>', methods=['DELETE'])
@require_auth
def delete_loan(loan_id):
    """Delete a loan entry."""
    col = get_user_subcollection(g.username, 'loans')
    doc_ref = col.document(loan_id)

    doc = doc_ref.get()
    data = request.get_json(silent=True) or {}
    if not doc.exists:
        return jsonify({'error': 'Loan not found'}), 404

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
    bump_version(g.username, 'loans')
    return jsonify({'message': 'Loan deleted'}), 200
